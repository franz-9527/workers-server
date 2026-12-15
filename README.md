# workers-server 隔离测试仓库

本仓库只提供 `franz-9527/workers` 的服务端隔离测试环境。正式源码、业务测试及集成基线均以 `workers` 指定开发分支为准。

## 长期保留内容

| 路径 | 用途 |
| --- | --- |
| `README.md` | 使用范围、测试交接和清理规范 |
| `.gitignore` | 防止日志、依赖、凭据和临时快照被误提交 |
| `tools/check-clean-state.py` | 收尾时检查 Git 索引，只允许明确登记的通用基础设施 |
| `.github/workflows/actions-housekeeping.yml` | 每周清理超过 7 天的 Actions 运行记录和产物 |

经审查的固定验收入口 `.github/workflows/isolated-acceptance.yml` 已安装并完成 readiness 首次真实验收及 full 集中回归，长期保留。除此之外不长期保留业务模块、版本 SQL、专项夹具、源码压缩包、测试结果文件或临时 workflow。业务断言在正式仓库维护，测试时取对应提交的版本，不在两仓库分别维护。

## 使用边界

- 本仓库只用于 franz-9527/workers 的隔离测试，不是正式源码仓库、集成分支、生产部署来源或代码回写来源。
- **禁止在 franz-9527/workers 源码仓库工作区运行测试、构建、lint、数据库迁移或测试脚本。** 正式仓库只用于读取、审查、修改和提交源码。
- PHP、Go、MySQL、Redis、数据库迁移及服务端集成测试统一优先在本仓库隔离 Runner 内通过只读凭据临时检出准确 source SHA，私有源码不得提交至本公开仓库。
- 小程序 UI、交互和微信原生能力通过测试站、测试小程序/测试号及微信开发者工具验证；不要把整套小程序源码复制到本仓库。确需服务端契约夹具时只同步最小必要文件。
- 本仓库为公开仓库。只同步本次必需、可公开的最小源码和合成夹具；不得提交真实用户数据、生产配置、密钥、数据库备份或完整正式仓库归档。
- 默认 GITHUB_TOKEN 不能直接 checkout 私有 workers。统一使用 repository Actions secret `WORKERS_READ_TOKEN`：仅授权 workers 的细粒度 PAT，Contents: Read-only、Metadata: Read-only，其他权限不授予。用户自行配置与轮换；不得在聊天、文件、日志或 Git 历史保存密钥值。缺失或失效时停止并记录未执行，不自动回到源码仓测试。
- 复用现有 main，不为一次测试创建新分支。未经用户明确授权，不新建分支、不重写历史、不强制推送。
- 本仓库不部署生产、不发行正式包，也不作为向 workers 回写代码的来源。

## 固定验收入口（已安装）

后续默认使用一个经维护者审查的常驻验收工作流，避免每轮新建与删除 YAML。界面仅允许手动选择 main、完整 40 位 source SHA 和以下预设套件；不接受任意命令、仓库、路径或分支输入。业务断言仍在 workers 维护，不能用空套件、跳过或静态检查冒充通过。

以下固定 suite 已开放，由 workers 候选内的 `tools/acceptance-plan.json` 动态生成任务矩阵；新增测试通常只需在源码仓维护，不再重新安装工作流。`trade` 的实库和领域契约仍按实际用例取证，不能视为全部订单资金矩阵。

| suite | 范围 |
| --- | --- |
| full | 最终候选的全部自动化门禁，去重且检查必需覆盖 |
| trade | 订单、交易卡片、资金、收费、收款码 |
| chat | 消息、权限、媒体与 Redis |
| sc | 字符集、普通开单、平台代开单及历史升级夹具 |
| oc-gap | 订单会话、跨会话转发及资金回归补测 |
| database | 新装、历史与现网基线升级、重复迁移、恢复 |
| database-current | 从固定的 3.0.13 交付 SHA 开始验证同版本覆盖或后续升级，也包含在 database 与 full |
| admin | 后台 PHP/浏览器/runtime 检查 |
| miniapp | 小程序静态及编译门禁（不代替真机） |
| readiness | PHP/Go 混合依赖门禁及实际权限探针 |
| release | 联合包本地构建和脱敏结构/校验检查，不发布、不上传私有包 |

首次真实运行 [48350356175](https://github.com/franz-9527/workers-server/actions/runs/48350356175) 已通过；固定候选 `694631ad892f758503c7f280e7ae27ed32196d0f` 的聊天专项 [48371933517](https://github.com/franz-9527/workers-server/actions/runs/48371933517) 与 full [48375606752](https://github.com/franz-9527/workers-server/actions/runs/48375606752) 均实际成功（full 19/19 Job，含 plan）。严格清理检查已在实际 Run 中通过。新增加的任务按新候选独立验收；不把该 Run 视为真实渠道、真机或全部业务逐项通过。用户明确允许公开仓库运行，不要求私有化或额外人工审批；仍限制工作流修改权限，仅使用既有只读凭据，不扩大授权。执行候选必须是已经审查的 workers main 历史提交，拒绝不属于受信任集成历史的 SHA。公开结果仅限源 SHA、编排 SHA、运行时、固定套件标识、用例状态等脱敏证据；不得发布私有产物。取消、超时、跳过、空匹配、执行失败一律不得登记通过。

可在 Actions → Isolated acceptance → Run workflow 选择 main、完整 source SHA 和 suite，或在受信任的 main 更新 `.github/acceptance-request.json`（仅 `source_sha`、`suite` 两个字段）触发同一工作流。保留固定入口，不反复安装或删除。

## 一次测试的完整流程

1. 获取 workers 指定分支最新提交，确认准确 source SHA、被测文件清单、正式回归入口和所需依赖；开发改动仍在 workers 完成并提交。
2. 禁止回到 workers 工作区运行测试。需要独立 Runner/MySQL/Redis 环境时，优先使用已实际启用的固定入口；未启用或确有不可复用专项时按批准的维护流程准备临时 workflow 和必要可公开合成夹具；使用 `WORKERS_READ_TOKEN` 临时 checkout 私有源码、固定完整 SHA、`persist-credentials: false`，实际核对 HEAD。仅允许受信任 main push（限定路径）或 main 手动执行，不接受外部 PR/pull_request_target 或任意未审查脚本。静态审查不得伪装成测试通过。
3. 私有源码仅存于临时 Runner 工作目录，不进入 Git 索引、公开 artifact、cache 或日志。确需提交的可公开合成夹具放在 .validation/，记录完整 source SHA、命令及运行时版本。临时 workflow 使用 temporary-*.yml，限定受信任 main 路径触发或手动执行。测试结束/失败均清理；限制仓库写入者及工作流修改权限，防止只读凭据被用于外传源码。
4. workflow 默认仅 contents: read，设置超时及按 workflow/ref 的 concurrency；普通测试启用 cancel-in-progress: true。测试只连接本次创建的隔离服务，禁止生产连接和真实短信、支付、微信通知等外部业务调用。
5. PHP CLI 完整业务测试运行时统一为 8.3.37（当前 CI 固定版本）；服务器运行最低为 8.3.0。独立版本边界专项可运行低补丁及 8.2 拒绝用例，不冒充完整业务测试。当前保留的 QA workflow 必须显式安装并校验 PHP 8.3.37；`verify.sh` 使用同一已验证的绝对 CLI 路径执行全部 PHP 测试，不得通过软链接伪装版本。此前临时调度器维护测试曾使用 PHP 7.4.33，已按测试仓清理规范从 main 删除；历史 Actions 运行记录仍可能显示旧版本（含 PHP 8.3.36）；历史运行证据保持实际版本。源码快照中的 `min_php: 7.4.0`、SQL 注释和旧兼容注释只描述历史兼容下限，不会选择或启动 PHP 7.4；源码快照受 `SOURCE_SHA` / `SOURCE_MANIFEST` 校验，不在测试仓库单独改写业务文件。数据库兼容验证使用 MySQL 5.7.44；Go 版本读取被测 go.mod，Redis 版本按被测模块规范固定。
6. 检查 run → jobs → steps → logs。记录 source SHA、测试仓库提交 SHA、run URL、实际运行时版本、命令和结果；有 artifact 时显式设置 retention-days: 7。结果写入正式仓库相关交接记录或提交说明；公开 Actions 仅输出脱敏结果摘要，不公开原始私有测试输出或源码，workflow 不自动提交日志和结果。
7. 确认正式代码与回归已提交到 workers 指定分支、结果已交接且没有在执行/排队的依赖任务后，删除全部临时源码、夹具、压缩包、结果和临时 workflow；保留经审查的固定入口及通用基础设施。失败或中断也需记录结果并清理；仍需复测的输入必须标明负责人和待办，不作为长期基础设施留下。
8. 暂存清理改动，执行 python3 tools/check-clean-state.py --require-acceptance和 git diff --cached --check，检查 diff 后用普通提交完成收尾，再核对远端 main。测试源码准备、必要修正和最终清理应各有明确目的，避免无意义空提交和细碎结果提交。

.gitignore 仅防误提交，不会删除已经跟踪的文件；收尾检查以 Git 索引为准。因此必须先 git add -A 再检查，不能只删除本地文件就宣称远端已清理。

## 验证结果与保留规则

- 测试仓库有提交、静态检查通过、旧 run 成功，都不能代替本次准确源提交的真实运行结果。
- `runner_id=0` 且 `steps=[]` 表示测试没有开始；记录“未执行”，不能记为代码测试失败或通过。失败或跳过的必需测试不能记为通过。
- 测试通过后仍须按正式仓库规范完成合并/发行门禁；本仓库不改变分支同步授权。
- 定期清理仅删除超过 7 天且已完成、最近未更新的 runs 和超过 7 天的 artifacts，每类每次最多 100 条；不删除进行中任务、提交、分支、Tag 或 Release。删除记录不返还已消耗的 Actions 分钟。
- 清理代码文件使用普通提交保留历史；历史敏感对象移除需另走平台敏感数据清除流程，普通删除提交不代表历史数据已移除。

正式仓库规则入口：[`AI 长期项目治理与代码 Review 规范`](https://github.com/franz-9527/workers/blob/main/docs/00-开发治理/AI长期项目治理与代码Review规范.md)、[`GitHub开发与仓库维护手册`](https://github.com/franz-9527/workers/blob/main/docs/00-开发治理/GitHub开发与仓库维护手册.md)、[`持续集成与测试执行规范`](https://github.com/franz-9527/workers/blob/main/docs/08-测试与验收/持续集成与测试执行规范.md)。

### 固定请求文件自动触发

保留现有手动入口。增加 main 上 `.github/acceptance-request.json` 的 push 触发；请求仅含完整历史 source_sha 与八个既定 suite 之一。提交固定请求文件即启动验收，不使用任意命令、外部仓库或分支参数；原有候选祖先校验、只读凭据、隔离 Runner、脱敏结果和清理规则保持不变。仅请求文件变更触发，不因 README 或日常源码更新自动测试。首次请求选择旧版冻结候选 8ef32dea821b31315f85399d457b84e452a85946 的 full，包含原有 18 个任务及已通过的 runtime-contract，预期含 plan 共 20 Job；必须由实际 Actions Run 确认，不能仅凭提交宣称触发成功。
