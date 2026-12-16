import { handle_provider_error } from '../../../common/errors.js';
import { http_json } from '../../../common/http.js';
import { retry_with_backoff } from '../../../common/retry.js';
import {
	BaseSearchParams,
	SearchProvider,
	SearchResult,
} from '../../../common/types.js';
import { validate_api_key } from '../../../common/validation.js';
import { config } from '../../../config/env.js';

interface ParallelSearchResponse {
	results: {
		url: string;
		title?: string | null;
		publish_date?: string | null;
		excerpts: string[];
	}[];
}

export class ParallelSearchProvider implements SearchProvider {
	name = 'parallel';
	description =
		'High-quality web search that ranks pages and returns long excerpts. Best for questions that need substance from the page, not just a title and short snippet.';

	async search(params: BaseSearchParams): Promise<SearchResult[]> {
		const api_key = validate_api_key(
			config.search.parallel.api_key,
			this.name,
		);

		const search_request = async () => {
			try {
				const source_policy: Record<string, string[]> = {};
				if (params.include_domains?.length)
					source_policy.include_domains = params.include_domains;
				if (params.exclude_domains?.length)
					source_policy.exclude_domains = params.exclude_domains;

				const data = await http_json<ParallelSearchResponse>(
					this.name,
					`${config.search.parallel.base_url}/search`,
					{
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							'x-api-key': api_key,
						},
						body: JSON.stringify({
							objective: `Find web pages that answer: ${params.query}`,
							search_queries: [params.query],
							// fast is the cheapest mode and still high quality
							mode: 'fast',
							advanced_settings: {
								max_results: params.limit ?? 10,
								...(Object.keys(source_policy).length > 0 && {
									source_policy,
								}),
							},
						}),
						signal: AbortSignal.timeout(
							config.search.parallel.timeout,
						),
					},
				);

				return data.results.map((result) => ({
					title: result.title ?? result.url,
					url: result.url,
					snippet: result.excerpts.join('\n'),
					source_provider: this.name,
					...(result.publish_date && {
						metadata: { publish_date: result.publish_date },
					}),
				}));
			} catch (error) {
				handle_provider_error(error, this.name, 'search');
			}
		};

		return retry_with_backoff(search_request);
	}
}
