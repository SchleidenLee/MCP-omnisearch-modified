import { handle_provider_error } from '../../../common/errors.js';
import { http_json } from '../../../common/http.js';
import { retry_with_backoff } from '../../../common/retry.js';
import { validate_api_key } from '../../../common/validation.js';
import { config } from '../../../config/env.js';

interface ParallelImageSearchResponse {
	results: {
		title: string;
		image_url: string;
		source_page_url: string;
		width?: number | null;
		height?: number | null;
	}[];
}

export interface ImageSearchResult {
	title: string;
	image_url: string;
	source_page_url: string;
	width?: number;
	height?: number;
}

export interface ImageSearchParams {
	query: string;
	limit?: number;
	mode?: 'fast' | 'advanced';
}

export class ParallelImageSearchProvider {
	name = 'parallel_images';
	description =
		'Search the web for images. Returns the direct image link, the page it appears on, and its size.';

	async search_images(
		params: ImageSearchParams,
	): Promise<ImageSearchResult[]> {
		const api_key = validate_api_key(
			config.search.parallel.api_key,
			this.name,
		);

		const search_request = async () => {
			try {
				const data = await http_json<ParallelImageSearchResponse>(
					this.name,
					`${config.search.parallel.base_url}/images/search`,
					{
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							'x-api-key': api_key,
						},
						body: JSON.stringify({
							objective: `Find images of: ${params.query}`,
							search_queries: [params.query],
							mode: params.mode ?? 'fast',
							advanced_settings: {
								max_results: Math.min(params.limit ?? 10, 20),
							},
						}),
						signal: AbortSignal.timeout(
							config.search.parallel.timeout,
						),
					},
				);

				return data.results.map((result) => ({
					title: result.title,
					image_url: result.image_url,
					source_page_url: result.source_page_url,
					...(result.width != null && { width: result.width }),
					...(result.height != null && { height: result.height }),
				}));
			} catch (error) {
				handle_provider_error(error, this.name, 'search images');
			}
		};

		return retry_with_backoff(search_request);
	}
}
