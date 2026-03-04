-- CreateIndex
CREATE INDEX "idx_scan_logs_event_result" ON "scan_logs"("event_id", "result");

-- CreateIndex
CREATE INDEX "idx_scan_logs_event_result_time" ON "scan_logs"("event_id", "result", "scanned_at");
