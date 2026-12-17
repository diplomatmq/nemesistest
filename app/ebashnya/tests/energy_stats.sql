-- PostgreSQL. Run on a restricted, anonymized staging restore. Only aggregate outputs.
BEGIN TRANSACTION READ ONLY;
SELECT count(*) AS accounts, sum(skips) AS outstanding,
       count(*) FILTER (WHERE skips>0) AS holders,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY skips) AS median
FROM app_players WHERE id>0 AND flagged=0;

SELECT what, count(DISTINCT uid) AS accounts, sum(n) AS units, sum(-delta) AS stars
FROM app_star_ledger
WHERE what IN ('skips','skip-used','energy','energy-convert','clan-skips')
  AND ts>=extract(epoch FROM current_timestamp - interval '30 days')
GROUP BY what;

SELECT (to_timestamp(ts) AT TIME ZONE 'Europe/Moscow')::date AS day,
       cls, room/50 AS band, count(DISTINCT uid) AS accounts,
       count(*) AS attempts, sum(win) AS wins, sum(auto) AS automatic, avg(dur) AS mean_duration
FROM app_fight_log
WHERE ts>=extract(epoch FROM current_timestamp - interval '30 days')
GROUP BY 1,2,3 HAVING count(DISTINCT uid)>=5 ORDER BY 1,2,3;

-- After shadow has been activated, count unmet demand and compare with accepted actions.
SELECT (to_timestamp(moment) AT TIME ZONE 'Europe/Moscow')::date AS day, reason,
       count(*) AS permits, count(DISTINCT uid) AS accounts,
       sum((detail::jsonb->>'requested')::int) AS requested, sum(-delta) AS affordable
FROM ow_ledger
WHERE detail::jsonb->>'phase'='shadow' AND detail::jsonb->>'requested' IS NOT NULL
GROUP BY 1,2 ORDER BY 1,2;
ROLLBACK;
