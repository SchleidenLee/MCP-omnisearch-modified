# 待办：新增搜索供应商接入

> 创建：2026-12-15 状态：部分完成（2026-12-15 已接入 Parallel 搜索 / 读网页 / 搜图，Brave 已配 key 并上线，均已部署到运行目录）已完成的做法：项目在 WSL 里编译（`./node_modules/.bin/vp pack`），再把
> `dist/` 复制到运行目录
> `X:\AI\MCP\mcp-omnisearch\dist\`；运行目录有自己的
> `.env`，新增 key 要写到那里才生效。目标：接入 `PROVIDER_TESTING.md`
> 里测试通过的供应商，同时保证现有四个工具（`web_search`、`web_extract`、`ai_search`、`github_search`）行为稳定。配套文件：`PROVIDER_TESTING.md`（供应商申请、key、测试结果）。

---

## 现状

| 项目          | 现在的情况                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 工具          | `web_search`、`web_extract`、`ai_search`、`github_search`，定义在 `src/server/tools/`                                                      |
| 搜索供应商    | tavily、exa、brave、parallel（均已配 key）；kagi、kagi_enrichment（有代码，没配 key）                                                      |
| 读网页供应商  | firecrawl（scrape / crawl / map / extract / actions）、tavily extract、exa contents、parallel extract（取网页全文）                        |
| 搜图          | parallel_images，工具名 `image_search`（2026-12-15 新增）                                                                                  |
| AI 回答供应商 | linkup、exa_answer、kagi_fastgpt                                                                                                           |
| 通用机制      | `ProviderRegistry` + `ProviderSelector`（优先级、权重）+ `CooldownManager`（限流 / 月度额度）+ 回调钩子，由 `execute_with_fallback` 串起来 |
| 配置          | `src/config/env.ts`；优先级、冷却、权重通过环境变量里的 JSON 配置，默认值是空对象                                                          |
| 代理          | 已设置 `HTTP_PROXY` / `HTTPS_PROXY`                                                                                                        |

## 一、接入新供应商

每家的改动都遵循同一个模式：在 `src/providers/<类别>/<名称>/index.ts`
新建文件，在 `src/config/env.ts` 加环境变量，在对应工具文件里
`registerProvider`，补单元测试。

**写代码之前必须先做的一步：查官方文档，确认请求格式。**
每家供应商的接口格式都可能不一样，不能照着别家的写法或凭印象猜。Parallel 第一次测试就因为格式猜错被拒绝（必须传关键词列表，结果数量要放在内层字段里）。每家要确认的内容：

- 请求地址和请求方法
- 验证方式（请求头名称、格式）
- 必填字段和可选字段（尤其是查询内容、结果数量、时间过滤、限定网站分别叫什么、放在哪一层）
- 分页或上限
- 返回结果的字段结构
- 出错时的状态码和错误内容（用于判断额度用完、限流、key 无效）

确认后把要点记进 `PROVIDER_TESTING.md`
的「请求格式记录」表，再动手写代码。

### 1.1 第一批：不要 key，当天可做

| 供应商             | 接入的工具                  | 要点                                                                                                                                              |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parallel 免 key 版 | `web_search`、`web_extract` | 只支持 MCP 协议（`https://mcp.parallel.ai/mcp`），需要发 JSON-RPC 请求，和现有的普通 HTTP 供应商写法不同，要先做一个小工具函数处理 MCP 握手和调用 |
| DuckDuckGo         | `web_search`                | 解析 HTML 页面，要写容错：页面结构变了就返回“不可用”，让后备链继续往下走                                                                          |
| You.com、AnySearch | `web_search`                | 普通 HTTP 接口，按 IP 限流，要加冷却处理                                                                                                          |
| Jina Reader        | `web_extract`               | 普通 HTTP 接口，只能读网页                                                                                                                        |

### 1.2 第二批：需要申请 key

| 供应商               | 接入的工具                  | 要点                                                                                                                           |
| -------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Parallel 绑卡版      | `web_search`、`web_extract` | **已完成**（2026-12-15）：搜索用 fast 档，读网页取全文；有 key 时优先于免 key 版                                               |
| Brave                | `web_search`                | **已完成**（2026-12-15）：key 已写入运行目录 `.env`，项目内实测通过                                                            |
| 智谱、博查、DeepSeek | `web_search`                | 智谱已放弃（没有免费额度，用户决定）；博查、DeepSeek 未申请。国内接口，必须绕过代理（设置 `NO_PROXY`），否则请求会走代理出问题 |
| Ollama Web Search    | `web_search`、`web_extract` | 额度不透明，优先级放低                                                                                                         |
| SearXNG              | `web_search`                | 需要用户部署好实例后，把地址填进配置                                                                                           |

### 1.3 新增工具：搜图（已完成，2026-12-15）

已用 Parallel 的搜图接口新增工具 `image_search`，代码在
`src/server/tools/image-search.ts`。目前只有 Parallel 一家支持搜图，暂时没有后备供应商，Parallel 不可用时直接报错。

- 入参：关键词或描述、数量（上限以接口参数参考为准）
- 返回：标题、图片直链、图片所在网页、宽高
- 写代码前先读参数参考页
  https://docs.parallel.ai/api-reference/search/image-search.md
  ，确认数量上限、尺寸或比例过滤等参数
- 不和其他供应商混用，单独作为一个工具

### 1.4 不接入

Perplexity、Grok、MiniMax、Kagi：没有免费额度，或门槛高，和“免费聚合”的定位不符。

## 二、功能适配（不同供应商能力不一样）

### 2.1 先建一张能力表

在 `src/server/provider-registry.ts` 的 `ProviderDefinition`
里，把每家支持的能力写成明确字段，选择供应商时按能力筛选，不再只看有没有 key。

| 能力           | 字段（建议）                                     | 说明                                                          |
| -------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| 返回的内容形态 | `result_kind`: `results` / `excerpts` / `answer` | 结果列表、给模型看的摘录、AI 写好的回答，三者不能混在一起返回 |
| 时间范围过滤   | `supports_time_range`                            | 支持 `before:` `after:` 之类参数的只有 Brave、Kagi 等         |
| 限定网站       | `supports_site_filter`                           | 支持 `site:` 语法                                             |
| 结果数量可调   | `supports_count`，并写明上限                     | 免 key 版 Parallel 不能调数量                                 |
| 语言、地区     | `supports_language`、`supports_country`          |                                                               |
| 读网页方式     | `fetch_kind`: `live` / `cached`                  | Exa 读的是缓存副本，Firecrawl、Jina、Parallel 读的是实时内容  |
| 是否需要代理   | `needs_proxy`: `never` / `always`                | 国内供应商设为 `never`                                        |

### 2.2 参数不支持时的处理

调用方传了某家不支持的参数时，统一规则：**忽略该参数，并在返回结果里注明“某参数未生效”**，不要报错中断，也不要静默丢弃。

### 2.3 返回格式统一

所有供应商都转换成同一种内部结果格式（标题、网址、摘要、发布时间、来源供应商）。缺少的字段留空，不自己编造。返回结果里带上供应商名称，方便排查哪家出的问题。

### 2.4 错误识别

在现有的错误分类（额度用完、限流、服务端错误）基础上，为每个新供应商补充它特有的错误码，写进错误映射，保证额度用完时触发月度冷却，限流时触发短暂冷却。

## 三、保证现有四个工具稳定

### 3.1 固定默认优先级

现在优先级默认是空对象，供应商顺序不固定。要给每个类别设置默认顺序，并保证新加的供应商排在已验证的供应商后面，例如：

- `web_search`：exa → tavily → parallel → duckduckgo
- `web_extract` 读单个网页：firecrawl scrape → exa contents → tavily
  extract → jina
- `ai_search`：exa_answer → linkup

### 3.2 每家供应商一份真实调用测试

新建 `scripts/test-providers.mjs`：从 `.env`
读取 key，逐家发一条真实查询，输出成功或失败、耗时、返回条数。`PROVIDER_TESTING.md`
里的“测试状态”就用这个脚本的结果来填。

### 3.3 四个工具各一份回归测试

每个工具至少覆盖：首选供应商成功、首选失败后切换后备、全部失败时给出明确报错、传了不支持的参数时不中断。

### 3.4 接入顺序

每家供应商单独接入、单独测试、单独提交，不要一次接入多家，出问题时才能确定是哪家引起的。

## 四、验收标准

- [ ] 四个工具在现有供应商上的回归测试全部通过
- [ ] 每个新供应商都能用测试脚本真实调用成功，结果记录在
      `PROVIDER_TESTING.md`
- [ ] 关掉任意一家供应商的 key，四个工具仍然能通过后备供应商正常工作
- [ ] 传了某家不支持的参数时，调用不报错，并在结果里注明
- [ ] README 补充新供应商的说明和配置方法

## 五、需要你决定的事

- [ ] SearXNG 是否由你来部署，部署地址是什么
- [ ] Parallel 是否愿意绑卡（不绑卡只能用免 key 版，不能调参数）
- [ ] 第一批接入的顺序是否按上面的排法

---

# 旧计划：mcp-omnisearch API 优先级与 Fallback 机制 - 实施计划

> **最后更新**: 2026-05-22  
> **状态**: 已完成 (Completed)  
> **目标**: 为 mcp-omnisearch 添加 API 优先级、Fallback 机制、冷却期管理、权重负载均衡和 Callback 钩子。

---

## 📊 背景分析

### 当前架构

- **ProviderRegistry**: 统一管理所有 API 提供者的注册、状态追踪和实例获取。
- **API Key 验证**: 通过 `is_api_key_valid()` 检查 API Key 是否有效。
- **状态追踪**: 每个 Provider 有 `available`/`unavailable` 状态。
- **错误处理**: 通过 `ProviderError` 处理提供者不可用的情况。

### 缺失功能

1.  **API 优先级**: 当前没有优先级概念，所有可用的 Provider 平等对待。
2.  **Fallback 机制**: 当一个 API 失败时，没有自动切换到下一个 API 的逻辑。
3.  **冷却期 (Cooldown)**: 没有速率限制或冷却期管理（特别是"直到下月一号"的月度冷却）。
4.  **权重/负载均衡**: 没有权重分配或轮询机制。
5.  **Callback 机制**: 没有回调钩子供外部监听 API 调用状态。

---

## 📋 Pending List

### Phase 1: 核心数据结构扩展

#### 1.1 扩展 `ProviderDefinition` 接口

**文件**: `src/server/provider-registry.ts`

**修改内容**:

```typescript
export interface ProviderDefinition<T> {
	// ... 现有字段

	// 新增：优先级 (1-10, 1 为最高优先级)
	priority?: number;

	// 新增：权重 (用于负载均衡，默认 1)
	weight?: number;

	// 新增：冷却期配置
	cooldown_config?: {
		type: 'fixed' | 'monthly';
		duration_ms?: number; // fixed 类型时使用
	};

	// 新增：最大重试次数
	max_retries?: number;
}
```

#### 1.2 新增 `CooldownManager` 类

**文件**: `src/server/cooldown-manager.ts` (新建)

**功能**:

- 管理每个 Provider 的冷却期
- 支持固定时长冷却和"直到下月一号 00:00:00"的动态冷却
- 提供冷却状态查询

**核心方法**:

```typescript
class CooldownManager {
	setCooldown(
		providerId: string,
		durationMs: number,
		reason: string,
	): void;
	setMonthlyCooldown(providerId: string, reason: string): void;
	isAvailable(providerId: string): boolean;
	getRemainingTime(providerId: string): number;
	clearCooldown(providerId: string): void;
	getAllStatus(): Record<
		string,
		{ availableAt: number; reason: string }
	>;
}
```

#### 1.3 新增 `ProviderUsageTracker` 类

**文件**: `src/server/provider-usage-tracker.ts` (新建)

**功能**:

- 记录每个 Provider 的调用历史
- 计算成功率、平均响应时间
- 检测异常模式（如连续失败）

**核心方法**:

```typescript
class ProviderUsageTracker {
	recordCall(
		providerId: string,
		success: boolean,
		durationMs: number,
	): void;
	getSuccessRate(providerId: string, windowMinutes: number): number;
	getAvgResponseTime(
		providerId: string,
		windowMinutes: number,
	): number;
	getCallCount(providerId: string, windowMinutes: number): number;
}
```

---

### Phase 2: 智能选择器实现

#### 2.1 新增 `ProviderSelector` 类

**文件**: `src/server/provider-selector.ts` (新建)

**功能**:

- 根据优先级、权重、冷却期、成功率选择最佳 Provider
- 支持轮询 (Round-Robin) 和加权随机 (Weighted Random) 策略
- 返回带 Fallback 的候选列表

**核心方法**:

```typescript
class ProviderSelector {
  constructor(
    private registry: ProviderRegistry<any>,
    private tracker: ProviderUsageTracker,
    private cooldownManager: CooldownManager
  );

  select(category: ProviderCategory, toolName: string): string;
  selectWithFallback(category: ProviderCategory, toolName: string): string[];
  reset(): void;
}
```

---

### Phase 3: Callback 机制

#### 3.1 新增 `ProviderCallback` 类型和注册表

**文件**: `src/server/provider-callbacks.ts` (新建)

**功能**:

- 允许外部注册回调函数
- 在 API 调用前后触发回调
- 支持异步回调

**核心结构**:

```typescript
type ProviderCallback = (
	event: ProviderEvent,
) => void | Promise<void>;

interface ProviderEvent {
	type:
		| 'before_call'
		| 'after_call'
		| 'error'
		| 'cooldown_enter'
		| 'cooldown_exit';
	providerId: string;
	category: ProviderCategory;
	toolName: string;
	timestamp: number;
	success?: boolean;
	error?: Error;
	metadata?: any;
}

class CallbackRegistry {
	register(callback: ProviderCallback): void;
	emit(event: ProviderEvent): Promise<void>;
}
```

---

### Phase 4: 工具层集成

#### 4.1 修改 `web-search.ts`

**文件**: `src/server/tools/web-search.ts`

**修改内容**:

- 使用 `ProviderSelector` 替代直接的 `require()` 调用
- 实现 Fallback 逻辑：当首选 API 失败时，自动尝试下一个
- 在调用前后触发 Callback
- 捕获错误并触发冷却

**伪代码示例**:

```typescript
const selector = new ProviderSelector(searchRegistry, usageTracker, cooldownManager);

async function webSearchTool(params: any) {
  const candidates = selector.selectWithFallback('search', 'web-search');

  for (const providerId of candidates) {
    if (!cooldownManager.isAvailable(providerId)) continue;

    await callbackRegistry.emit({ type: 'before_call', ... });
    const startTime = Date.now();

    try {
      const provider = searchRegistry.require(providerId, 'web-search');
      const result = await provider.search(params.query);

      usageTracker.recordCall(providerId, true, Date.now() - startTime);
      await callbackRegistry.emit({ type: 'after_call', success: true, ... });
      return result;

    } catch (error) {
      usageTracker.recordCall(providerId, false, Date.now() - startTime);

      if (isQuotaExceeded(error)) {
        cooldownManager.setMonthlyCooldown(providerId, 'quota_exceeded');
      } else if (isRateLimited(error)) {
        cooldownManager.setCooldown(providerId, 60000, 'rate_limited');
      }

      await callbackRegistry.emit({ type: 'error', error, ... });
    }
  }

  throw new Error('All providers failed or are in cooldown');
}
```

#### 4.2 同样修改其他工具文件

- `src/server/tools/ai-search.ts`
- `src/server/tools/web-extract.ts`
- `src/server/tools/github-search.ts`

---

### Phase 5: 配置与环境变量

#### 5.1 扩展 `env.ts`

**文件**: `src/config/env.ts`

**新增配置**:

```typescript
// API 优先级配置 (JSON 字符串)
// 示例: '{"search": {"tavily": 1, "brave": 2, "kagi": 3}}'
export const API_PRIORITY_CONFIG = process.env.API_PRIORITY_CONFIG;

// 冷却期配置 (JSON 字符串)
// 示例: '{"tavily": {"type": "monthly"}, "brave": {"type": "fixed", "duration_ms": 60000}}'
export const COOLDOWN_CONFIG = process.env.COOLDOWN_CONFIG;

// 权重配置 (JSON 字符串)
// 示例: '{"tavily": 5, "brave": 3, "kagi": 2}'
export const WEIGHT_CONFIG = process.env.WEIGHT_CONFIG;

// 是否启用回调 (布尔值)
export const ENABLE_CALLBACKS =
	process.env.ENABLE_CALLBACKS === 'true';
```

#### 5.2 新增配置解析器

**文件**: `src/config/provider-config.ts` (新建)

**功能**:

- 解析环境变量中的 JSON 配置
- 将配置应用到 `ProviderDefinition`
- 提供默认值

---

### Phase 6: 辅助模块

#### 6.1 错误映射表

**文件**: `src/common/error-mapping.ts` (新建)

**功能**: 统一不同 API 的错误格式，提供标准化的错误类型判断。

```typescript
interface ErrorMapping {
	providerId: string;
	patterns: {
		statusCode?: number[];
		messageRegex?: RegExp;
		errorCode?: string[];
	};
	errorType:
		| 'quota_exceeded'
		| 'rate_limited'
		| 'auth_failed'
		| 'server_error'
		| 'unknown';
}

function classifyError(providerId: string, error: any): string;
```

#### 6.2 监控与调试端点

**文件**: `src/server/debug-endpoints.ts` (新建)

**功能**: 通过 MCP resource 暴露内部状态，方便调试。

```typescript
{
  uri: 'omnisearch://status/providers',
  name: 'Provider Status',
  description: 'Current status of all providers',
  handler: () => ({
    cooldowns: cooldownManager.getAllStatus(),
    stats: usageTracker.getAllStats(),
    available: registry.ids(),
  })
}
```

---

### Phase 7: 测试与文档

#### 7.1 单元测试

- `src/server/cooldown-manager.test.ts`
- `src/server/provider-usage-tracker.test.ts`
- `src/server/provider-selector.test.ts`
- `src/server/provider-callbacks.test.ts`

#### 7.2 集成测试

- `src/server/tools/web-search.integration.test.ts`
  (测试 Fallback 逻辑)

#### 7.3 更新 README

- 添加新功能说明
- 添加配置示例
- 添加回调机制使用说明

---

## 🔍 逻辑完整性分析

### ✅ 已覆盖的逻辑

1.  **API 优先级**: 通过 `priority` 字段和 `ProviderSelector` 实现。
2.  **Fallback 机制**: 通过 `selectWithFallback()`
    返回候选列表，工具层循环尝试。
3.  **冷却期**: 通过 `CooldownManager`
    实现，支持固定时长和"直到下月一号"。
4.  **权重/负载均衡**: 通过 `weight` 字段和加权随机算法实现。
5.  **Callback 机制**: 通过 `CallbackRegistry` 实现，支持异步回调。
6.  **错误处理**: 工具层捕获错误，判断错误类型，触发相应冷却策略。
7.  **配置管理**: 通过环境变量 JSON 配置，支持动态调整。

### ⚠️ 潜在风险与解决方案

| 风险点             | 描述                         | 解决方案                                                          |
| ------------------ | ---------------------------- | ----------------------------------------------------------------- |
| **并发安全**       | 多请求同时写入冷却状态       | Node.js 单线程模型天然避免；或使用 async-mutex                    |
| **冷却期持久化**   | 重启后冷却状态丢失           | 接受重启重置（月度额度本身会刷新）；或写入 `.cooldown-state.json` |
| **回调失败阻断**   | 回调异常影响主流程           | `CallbackRegistry.emit()` 捕获异常，记录日志但不阻断              |
| **配置热重载**     | 运行时修改配置不生效         | 方案 A: 重启生效（推荐）；方案 B: 监听文件变化（复杂）            |
| **错误识别准确性** | 不同 API 错误格式不同        | 使用 `error-mapping.ts` 统一映射；依赖 HTTP 状态码                |
| **负载均衡公平性** | 高权重但低成功率导致大量失败 | 引入"成功率惩罚"机制；设置"最大连续失败次数"阈值                  |

---

## 🎯 实施顺序建议

1.  **Phase 1**: 建立核心数据结构（`CooldownManager`,
    `ProviderUsageTracker`）
2.  **Phase 2**: 实现智能选择器（`ProviderSelector`）
3.  **Phase 3**: 实现回调机制（`CallbackRegistry`）
4.  **Phase 4**: 集成到工具层（修改 `web-search.ts` 等）
5.  **Phase 5**: 添加配置支持（`env.ts`, `provider-config.ts`）
6.  **Phase 6**: 添加辅助模块（`error-mapping.ts`,
    `debug-endpoints.ts`）
7.  **Phase 7**: 编写测试和文档

---

## 📝 备注

- 本计划遵循"Obsidian 备份优先 -> 用户审批 -> 同步至 CoPaw 工作区"的工作流。
- 所有修改需先在 Obsidian
  (`D:\Schleiden\Obsidian\`) 中记录，获得 Sean 老师批准后再执行。
- 冷却期设计特别考虑了 API 月度额度刷新的场景，支持"直到下月一号"的动态冷却。
