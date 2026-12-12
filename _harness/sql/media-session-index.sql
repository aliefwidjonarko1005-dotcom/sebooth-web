-- Photo pages load media by session_id. Without this index every page read the whole media table.
-- Applied to production on 2026-12-12 as migration add_media_session_id_index.
create index if not exists media_session_id_idx on public.media (session_id);
