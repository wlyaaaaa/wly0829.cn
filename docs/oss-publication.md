# GitHub Pages 文档与 OSS 资源契约

本站将 HTML 与站点控制文件交给 GitHub Pages，把图片、视频、样式、脚本、字体和搜索资源放在上海 OSS。资源迁移保留内容及素材原字节，导航和实时状态 API 保持原目标。当前上传和成品推送只使用本机 `site-astro/tools/publish_site.py`；完整命令、计时和失败回执见 [发布与扫描](publish-and-scan.md)。本页说明仍在使用的准备库与历史证据解析，不另设上传、封口或回退入口。

## 目标与输入

正式资源目标仍为 `wly0829-img-media-shanghai`、`cn-shanghai`；公共读取地址由 `config/build.json` 的 `asset_base_url` 决定，默认 `https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com`，同时支持 IPv4 与 IPv6。桶、对象和管理端点不变；旧的 `<桶名>.oss-cn-shanghai.aliyuncs.com` 继续可用。若需改回旧读取地址，改配置后重新构建、扫描和发布。此前北京桶只保留原备用关系。

构建只改副本中的精确资源来源，覆盖图片、样式、脚本、字体、视频、重试允许来源、分享图片和下载资源；冻结原件及历史 URL、哈希、验收基线保持原始事实。改写版本 8 接续同桶旧、新地址，旧版本 1–7 仍按原语义重放。内容未变的对象保留原 key，地址变化重新做新域名 HEAD；这一步失败会停止，不转为覆盖上传。保护当前版、紧邻上一成功版和仍在途发布的对象，更早的历史清单用于定位和回查。`wly0829-assets-shanghai-20261003` 只剩兼容测试，2026-11-06 只读检查返回 `NoSuchBucket`，没有把它列作现役素材来源。

本机发布器沿用 `E:\Tools\aliyun-cli\aliyun.exe` 和已有 `website-images` profile，不查看或复制凭据，不另登录，不改桶、Referer 或 CORS 设置。素材不因跨来源而重画、重编码或改分辨率。视频挂载、遮罩和封面需要它们自己的真实来源证据；准备器只改资源地址，不替产品选择新的媒体。

输入是完整当前源包。`release-manifest.json` 中的文件大小、SHA-256 和库存须对应实际文件，旧下层路由不能因只改部分页面而被裁掉。只有 HTML 和远端地址的 Pages 包不能冒充完整媒体源；上一清单仅提供同代、已有成功证据的对象地址和回执，不替代缺失源材料。

## 准备库输出

`prepare-oss-release.py finalize-dist` 是构建最后的离线步骤，完成地址改写和身份记录。扫描和发布只读取定稿后的同一份字节，发布器不再调用准备器。库内部的 `prepare` 使用新的临时输出目录，保留输入：

- `github/`：全部 HTML 与必要控制文件，HTML 只改资源引用；正文、普通导航、API、热区和转屏行为保留。
- `oss/`：非 HTML 内容资源，保留原相对路径及二进制字节。
- `oss-plan.json`：源包与输出身份、大小、版本对象键、引用闭包、逐字符 URL 改写记录、控制文件例外与汇总。本地准备状态不会冒充远端通过。
- `release-manifest.json`：`files` 对应 Pages 文件，`oss.objects` 对应 OSS 对象；已有批次、基线或回退字段保持它们原来的历史证据身份。

控制文件包括 `CNAME`、存在时的 `.nojekyll`、`robots.txt`、`sitemap.xml` 和发布清单，保留域名及抓取行为。根目录另保留 favicon.ico、apple-touch-icon.png 和 icon-192.png，后者从改写版本 10 开始留在 Pages，旧清单中的 OSS 图标继续按原对象凭证校验。当前 `site-dist` 成品另带最小 `.github/workflows/pages.yml`，使成品 push 能触发部署；该目录和 `.git` 不进入 Pages 上传包。

## 确定性地址改写

HTML 资源属性、srcset、内联 CSS 和 JSON 都按原页面地址解析；JSON 的 `avif_assets` 键和值同步改写。CSS 的根路径、相对 `url()` 和 `@import` 按 CSS 自身路径解析；JavaScript 模块 import、动态 import 和 Vite 预加载数组指向同代对象。普通导航和搜索记录的正文不因资源迁移而替换。

改写版本写入计划和清单，旧清单按其版本重放，缺版本号时按版本 1，不能用新逻辑冒充旧确定性产物。版本 2 起覆盖 `data-lazy-srcset` 与 `data-lazy-style`；当前离线定稿按每个资源的实际依赖内容生成地址，保留内容未变的旧地址。Vite 预加载数组和资源拼接前缀变更记入 URL 日志，不改其他业务分支。

本地核验重放同一改写并逐字节比较。输入漂移、未登记改动、二进制变化或缺失本地资源均报错。相同内容且地址不变的对象沿用原键、地址与真实回执；哈希相同但对象键变化也按本次变化处理，不能据哈希相同漏传新键。

## 当前传送与回读

显式提供的上一清单无效时直接失败；未提供时查实际成功部署的版本，不把仅本地 commit 或未部署成品当成上一成功发布。新发布器在本地独立成品仓库准备普通 `site-dist` 提交；源码分支不因发布而变动，也不把资源混进源码提交。

发布持既有 `wly0829-publication` 短锁，保留对象 pin，先上传变化资源，再传变化 HTML，最后更新清单。资源设置真实 MIME 和不可变长期缓存头；只对本次新传对象 HEAD 核大小及 ETag/Content-MD5，未变对象继承已核回执。再 GET 首页、驾驶舱、`/computer-access/` 与本次变化页，核 200 和 HTML 哈希。HEAD 是大小与对象内容摘要核对，不标作完整 GET 正文证明。

部署、公网页面回读和成功基线登记都通过后，发布器持同一把锁调用 `scripts/oss-retention.py`。它先结案已被这次成功发布取代的失败或中断登记，以及已离开最近两版、当时明确跳过回收的成功发布登记。结案要求原计划、登记内嵌计划、登记字段和对应发布回执相符。当前版、紧邻上一成功版、仍在进行或证据不足的登记在这一步保留。`publish-receipt.json` 内 `oss_retention.superseded_pins` 记录每份登记的编号、版本和结案或保留原因。预演、仅上传、仅检查用词、部署或公网回读失败均跳过这一步。

实际回收保留当前版和紧邻上一成功版完整清单中的对象及其引用，以及仍在途的发布占用。上一版取本次发布时已经冻结并核过的清单。对其余已登记素材核对精确对象名、版本、大小和 ETag。发版中断时，未写好回读回执的素材也可能已上传；相应登记结案后，正式发布生成的指纹键只要大小与上传前登记一致，就按本轮在 OSS 读到的版本和 ETag 清理。提交精确删除名单前，再核名单不碰保留范围、待删版本没有变；提交后回读实删结果。`--skip-retention` 仍跳过对象删除。

本次发布输出目录的 `oss-retention-plan.json` 保存精确计划，`oss-retention.json` 保存实删对象名、数量、字节数、删前和删后的 GetBucketStat 读数及残留。默认输出目录在 `E:\Cache\wly-site-build\publish-runs`，以 `publish-receipt.json` 内 `oss_retention.receipt` 为准。桶统计有延迟，实际删除按精确对象回读验收。补跑入口见 [发布与扫描](publish-and-scan.md#正式发布后回收-oss-旧对象)。

CI 使用 Ubuntu，只部署成品，不运行源码构建、扫描、公开内容门或旧全包核验。`upload-pages-artifact@v5` 的官方 tar 代码始终排 `.git`、`.github`；当前设置 `include-hidden-files: true`，保留成品中其余隐藏文件，不使用不存在的 exclude 输入。实际定义见 [官方 action.yml](https://raw.githubusercontent.com/actions/upload-pages-artifact/v5/action.yml)。

## OSS 自动清理

本人定（2026-12-06）：「没有用的意思是彻底没有用了或者会膨胀且看起来没有用」。两类都自动清：

- 彻底没用的：已无引用、也不再写入的旧前缀，退出使用的测试和试验对象，以及不再被保留版本引用的旧素材。
- 会持续变多、又没用途的：已经退出保留范围的访客旧代、历次发版留下的旧素材及其他只增不减、无人读取的副本。访问日志供历史查询，长期保留。

由写入程序或 OSS 本身按规则自动删，不再安排人工盘点和清理。任何新增 OSS 写入程序都要在上线前按这条定好谁清、何时清；停止写入的内容也要由已有规则收完。

| 内容 | 谁清、什么时候清 |
| --- | --- |
| 上海 `releases/` 的网站素材和随站备用读数 | `scripts/oss-retention.py` 在网站成功发布并通过公网回读后清掉失去引用的旧对象。照正式清单和在途登记保留当前版、上一成功版和正在发布的对象；分包随各自的实际对象键保留。 |
| 上海 `live/v1/visitor-content/` 的访客成品 | PCConfig 的访客成品发布器负责。换代时更新目录，再删目录不再引用的旧代；撤回时先撤目录，再清正文。保留当前代、上一代及正在安装的代，按页分包照同一目录维护。 |
| 上海 `live/v1/fallback.json` 的实时备用读数 | PCConfig 的备用发布器覆盖同一键；访客副本需要撤下时由它删除。 |
| 访问日志归档 | 阿里云投递到 `wly0829-access-logs-shanghai` 的 `access/wly0829-img-media-shanghai/`，供历史来访查询。长期保留，不设到期删除（2026-12-06 定）。 |
| 上海 `_v.gif`、北京备用素材 | 来访信标和已定的备用素材仍有用途，照常保留。 |

## 旧回执与迁移解析

准备库继续解析旧完整 GET、HEAD/CRC64/MD5、混合复用以及同版本机内容核验回执。它们分别保留原 `release_id`、checker 身份、对象指纹与核验方法，不把旧全包封口写成新发布的必要步骤，也不把新 HEAD 改名为旧正文核验。

定稿器的遗留资源解析仍使用对应历史提交中的 `site-release/release-manifest.json`。资源复制和继承逻辑在 `prepare-oss-release.py`。成品恢复按 [现役恢复入口](publish-and-scan.md#成品恢复) 从可用源码重新组装并发布，上一版独用素材随新版清理。

本地准备器保留 `--test-loopback` 的测试材料语义：loopback 计划明确为 `test_only`，不能作为生产传送。已有受控静态补取回执记录首次失败和一次实际补取、响应正文及 MIME/CORS，不能冒充原生冷网络或速度达标。记录这些迁移材料不表示本轮上传、Pages 部署或旧回退已执行。
