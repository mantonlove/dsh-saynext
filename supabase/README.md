# 服务端：接收样本的 edge function 与库表

## 组成

- `functions/saynext-feedback/index.ts`：HTTP 入口，把校验过的样本写进库。
- `functions/_shared/receiver.mjs`：CORS、体积上限、字段白名单与语义校验。**同时接受 `paired-text-v1`（15 字段）和 `paired-text-v2`（20 字段）**——老客户端不会因为服务端升级而失效。
- `migrations/*.sql`：表、行级权限、以及 `public.write_saynext_sample(jsonb)`。RPC 只给 `service_role` 执行，函数用它写库。

## 发布（本机没有 Docker，用 Management API 打包）

```bash
export SUPABASE_ACCESS_TOKEN=$(security find-generic-password -s CC/SUPABASE_PAT -w)
cd projects/dsh开发/dsh-saynext
npx --yes supabase@2.34.3 functions deploy saynext-feedback \
  --project-ref dlajjkozzyclcgypkxlf --use-api
```

`--use-api` 让 CLI 把 `index.ts` 与 `_shared/` 一起交给服务端打包；`--use-docker` 在无 Docker 的机器上会直接失败（历史坑：`functions download` 退出码 13 也是这个原因，下载走的是同一套本地 eszip 路径）。

## 迁移

没有数据库密码时走 Management API 的 SQL 接口，等价于在 Dashboard SQL Editor 执行：

```bash
PAT=$(security find-generic-password -s CC/SUPABASE_PAT -w)
curl -s -X POST "https://api.supabase.com/v1/projects/dlajjkozzyclcgypkxlf/database/query" \
  -H "Authorization: Bearer $PAT" -H 'Content-Type: application/json' \
  --data-binary "$(python3 -c 'import json,sys;print(json.dumps({"query":open(sys.argv[1]).read()}))' supabase/migrations/202612080001_saynext_feedback_v2.sql)"
```

迁移是幂等的（`add column if not exists` + `create or replace function`），重复执行没有副作用。

## 验收

```bash
URL=https://dlajjkozzyclcgypkxlf.supabase.co/functions/v1/saynext-feedback
# 1) 合法样本 → 204
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$URL" -H 'Content-Type: application/json' --data-binary @sample-v2.json
# 2) 少字段 / 未知 policy / 多余字段 / chosenRank 越过候选数 → 422
# 3) 写库后按 id 删除测试行，别把合成样本留在生产数据里
```

## 字段

| 协议 | 字段 | 说明 |
| --- | --- | --- |
| v1 | 15 个基础字段 | `id` `revision` `policy` `version` `day` `suggestion` `actual` `previousUser` `previousAssistant` `filled` `outcome` `autoIntent` `autoSevere` `manualIntent` `manualSevere` |
| v2 | 上面 15 个 + 5 个 meta | `promptVersion`(≤24) `model`(≤80) `nCandidates`(1–5) `chosenRank`(0–4，必须 < nCandidates) `genLatencyMs`(0–120000)；都可为 null |

`revision` 只增不减：同一条样本后续变化（用户发送、自评）以更高 revision 覆盖，服务端用 `where excluded.revision > saved.revision` 挡住乱序。
