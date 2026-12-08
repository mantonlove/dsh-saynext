-- 上报协议 v2：只加列，不改既有语义。老客户端继续发 v1，字段按 null 落库。
alter table saynext_private.samples
  add column if not exists prompt_version text,
  add column if not exists model text,
  add column if not exists n_candidates smallint,
  add column if not exists chosen_rank smallint,
  add column if not exists gen_latency_ms integer;

create or replace function public.write_saynext_sample(sample jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into saynext_private.samples as saved
    (id, revision, policy, version, day, suggestion, actual, previous_user, previous_assistant,
     filled, outcome, auto_intent, auto_severe, manual_intent, manual_severe,
     prompt_version, model, n_candidates, chosen_rank, gen_latency_ms)
  values ((sample->>'id')::uuid, (sample->>'revision')::int, sample->>'policy', sample->>'version',
    (sample->>'day')::date, sample->>'suggestion', sample->>'actual', sample->>'previousUser',
    sample->>'previousAssistant', (sample->>'filled')::boolean, sample->>'outcome',
    sample->>'autoIntent', (sample->>'autoSevere')::boolean, sample->>'manualIntent',
    (sample->>'manualSevere')::boolean,
    sample->>'promptVersion', sample->>'model', (sample->>'nCandidates')::smallint,
    (sample->>'chosenRank')::smallint, (sample->>'genLatencyMs')::int)
  on conflict (id) do update set revision = excluded.revision, suggestion = excluded.suggestion,
    actual = excluded.actual, previous_user = excluded.previous_user,
    previous_assistant = excluded.previous_assistant, filled = excluded.filled, outcome = excluded.outcome,
    auto_intent = excluded.auto_intent, auto_severe = excluded.auto_severe,
    manual_intent = excluded.manual_intent, manual_severe = excluded.manual_severe,
    prompt_version = excluded.prompt_version, model = excluded.model,
    n_candidates = excluded.n_candidates, chosen_rank = excluded.chosen_rank,
    gen_latency_ms = excluded.gen_latency_ms, updated_at = now()
  where excluded.revision > saved.revision and excluded.version = saved.version
    and excluded.policy = saved.policy and excluded.day = saved.day;
$$;
revoke all on function public.write_saynext_sample(jsonb) from public, anon, authenticated;
grant execute on function public.write_saynext_sample(jsonb) to service_role;
