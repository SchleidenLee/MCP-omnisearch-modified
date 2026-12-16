import { handle_provider_error } from '../../../common/errors.js';
import { http_json } from '../../../common/http.js';
import { retry_with_backoff } from '../../../common/retry.js';
import {
	ErrorType,
	ProcessingProvider,
	ProcessingResult,
	ProviderError,
} from '../../../common/types.js';
import {
	validate_api_key,
	validate_processing_urls,
} from '../../../common/validation.js';
import { config } from '../../../config/env.js';

interface ParallelExtractResponse {
	results: {
		url: string;
		title?: string | null;
		publish_date?: string | null;
		excerpts: string[];
		full_content?: string | null;
	}[];
	errors: { url: string; error_type: string }[];
}

export class ParallelExtractProvider implements ProcessingProvider {
	name = 'parallel_extract';
	description =
		'Read the full content of web pages (including PDFs and script-rendered pages) using Parallel Extract. Returns clean Markdown for each URL.';

	async process_content(
		url: string | string[],
	): Promise<ProcessingResult> {
		const urls = validate_processing_urls(url, this.name);

		const extract_request = async () => {
			const api_key = validate_api_key(
				config.processing.parallel_extract.api_key,
				this.name,
			);

			try {
				const data = await http_json<ParallelExtractResponse>(
					this.name,
					`${config.processing.parallel_extract.base_url}/extract`,
					{
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							'x-api-key': api_key,
						},
						body: JSON.stringify({
							urls,
							advanced_settings: { full_content: true },
						}),
						signal: AbortSignal.timeout(
							config.processing.parallel_extract.timeout,
						),
					},
				);

				if (data.results.length === 0) {
					const reason = data.errors
						.map((e) => `${e.url}: ${e.error_type}`)
						.join('; ');
					throw new ProviderError(
						ErrorType.PROVIDER_ERROR,
						`No content extracted from URL${reason ? ` (${reason})` : ''}`,
						this.name,
					);
				}

				const raw_contents = data.results.map((result) => ({
					url: result.url,
					content: result.full_content ?? result.excerpts.join('\n'),
				}));

				const combined_content = raw_contents
					.map((result) => result.content)
					.join('\n\n');

				const word_count = combined_content
					.split(/\s+/)
					.filter(Boolean).length;

				const failed_urls = data.errors.map((e) => e.url);

				return {
					content: combined_content,
					raw_contents,
					metadata: {
						word_count,
						failed_urls:
							failed_urls.length > 0 ? failed_urls : undefined,
						urls_processed: urls.length,
						successful_extractions: data.results.length,
					},
					source_provider: this.name,
				};
			} catch (error) {
				handle_provider_error(error, this.name, 'extract content');
			}
		};

		return retry_with_backoff(extract_request);
	}
}
