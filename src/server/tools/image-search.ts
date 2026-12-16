import { McpServer } from 'tmcp';
import type { GenericSchema } from 'valibot';
import * as v from 'valibot';
import { config } from '../../config/env.js';
import { ParallelImageSearchProvider } from '../../providers/search/parallel/images.js';
import { ProviderRegistry } from '../provider-registry.js';
import { handle_tool_result } from './responses.js';
import { large_result_mode_schema, query_schema } from './schemas.js';
import { get_provider_weight } from '../../config/provider-config.js';
import {
	get_usage_tracker,
	get_search_registry,
} from '../global-provider-services.js';

const providers = new ProviderRegistry<ParallelImageSearchProvider>();

export const initialize_image_search = (): boolean => {
	providers.clear();
	const definition = {
		id: 'parallel_images',
		name: 'parallel_images',
		category: 'search' as const,
		api_key_name: 'PARALLEL_API_KEY',
		tools: ['image_search'],
		capabilities: ['image_search'],
		api_key: config.search.parallel.api_key,
		create: () => new ParallelImageSearchProvider(),
		weight: get_provider_weight('parallel_images'),
	};
	providers.register(definition);

	const search_registry = get_search_registry();
	if (
		!search_registry.entries().some((e) => e.id === definition.id)
	) {
		search_registry.register(definition);
	}

	return providers.size > 0;
};

export const get_available = () => providers.names();

export const get_provider_status_entries = () =>
	providers.status_entries();

export const register_image_search = (
	server: McpServer<GenericSchema>,
) => {
	if (providers.size === 0) return;

	server.tool(
		{
			name: 'image_search',
			description:
				'Search the web for images. Use when you need to find photos, illustrations or other pictures. Returns the direct image URL, the page it appears on, and its size. Powered by Parallel.',
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: true,
			},
			schema: v.object({
				query: query_schema,
				limit: v.optional(
					v.pipe(
						v.number(),
						v.integer('Limit must be an integer'),
						v.minValue(1, 'Limit must be at least 1'),
						v.maxValue(20, 'Limit must be at most 20'),
						v.description('Maximum number of images (default: 10)'),
					),
				),
				mode: v.optional(
					v.pipe(
						v.picklist(['fast', 'advanced']),
						v.description(
							'fast (default) is cheapest; advanced returns better matches but is slower and costs more',
						),
					),
				),
				large_result_mode: large_result_mode_schema,
			}),
		},
		async ({ query, limit, mode, large_result_mode }) =>
			handle_tool_result(
				'image_search',
				async () => {
					const selected = providers.require(
						'parallel_images',
						'image_search',
					);

					const startTime = Date.now();
					try {
						const result = await selected.search_images({
							query,
							limit,
							mode,
						});
						get_usage_tracker().recordCall(
							'parallel_images',
							true,
							Date.now() - startTime,
						);
						return result;
					} catch (error) {
						get_usage_tracker().recordCall(
							'parallel_images',
							false,
							Date.now() - startTime,
						);
						throw error;
					}
				},
				{ large_result_mode },
			),
	);
};
