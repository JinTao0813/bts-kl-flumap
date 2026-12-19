export const releaseSQL = `-- Private release preparation. Bind the event slug and reviewed minimum count.
SELECT v.night, v.section, t.test, COUNT(*) AS report_count
FROM visits AS v
JOIN responses AS r USING (event, receipt_hash)
JOIN results AS t USING (event, receipt_hash, night)
WHERE v.event = ?1 AND r.status = 'eligible'
AND NOT EXISTS (SELECT 1 FROM holds h WHERE h.event=v.event AND h.night=v.night AND h.section=v.section)
GROUP BY v.night, v.section, t.test
HAVING COUNT(*) >= ?2
ORDER BY v.night, v.section, t.test;
`
