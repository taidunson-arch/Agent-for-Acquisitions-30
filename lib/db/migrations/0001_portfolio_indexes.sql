-- Additive; safe to apply to existing or freshly bootstrapped schemas.
CREATE INDEX IF NOT EXISTS buy_boxes_by_firm ON buy_boxes (firm);
CREATE INDEX IF NOT EXISTS deals_by_firm_updated_at ON deals (firm, updated_at);
CREATE INDEX IF NOT EXISTS deal_documents_by_firm_deal_id ON deal_documents (firm, deal_id);
CREATE INDEX IF NOT EXISTS deal_comps_by_firm_deal_id ON deal_comps (firm, deal_id);
CREATE INDEX IF NOT EXISTS dd_checklist_items_by_firm_deal_id ON dd_checklist_items (firm, deal_id);
CREATE INDEX IF NOT EXISTS learning_history_by_firm_deal_id_at ON learning_history (firm, deal_id, at);
CREATE INDEX IF NOT EXISTS deal_execution_by_firm_deal_id ON deal_execution (firm, deal_id);
