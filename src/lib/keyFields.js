// Key numbers the coach and analytics rely on (job 495). The head count lives
// in the settlement figures as `people`, so no new column is needed.
export const cleanCount = (v) => String(v ?? "").replace(/[^0-9]/g, "").slice(0, 6);
export const peopleOf = (figures) => {
  const n = parseInt(figures?.people, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const SKIP_KEY = (id) => `sp_door_count_skip_${id}`;
export const doorCountSkipped = (id) => { try { return !!localStorage.getItem(SKIP_KEY(id)); } catch { return false; } };
export const skipDoorCount = (id) => { try { localStorage.setItem(SKIP_KEY(id), "1"); } catch { /* no storage */ } };
