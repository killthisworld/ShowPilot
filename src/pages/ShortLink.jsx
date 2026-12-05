import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "@/api/supabaseClient";

// /l/<code>: a short link. Looks up the full address and opens it (a full
// load, so an invite's guest key and the like start from the real link).
export default function ShortLink() {
  const { code } = useParams();
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let gone = false;
    supabase.rpc("resolve_short_link", { p_code: String(code || "") }).then(({ data, error }) => {
      if (gone) return;
      if (error || !data || !String(data).startsWith("/")) { if (error) console.error(error); setBad(true); return; }
      window.location.replace(data);
    });
    return () => { gone = true; };
  }, [code]);
  return (
    <div className="min-h-[100dvh] bg-[#0d0d0d] text-white flex items-center justify-center px-6 text-center" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {bad ? (
        <div className="flex flex-col items-center gap-3">
          <p className="m-0 text-[16px] text-white/70">This link isn't right. Check it with whoever sent it.</p>
          <Link to="/" className="text-[14px] font-semibold" style={{ color: "#8CFF3D" }}>Go to Show Pilot</Link>
        </div>
      ) : (
        <div className="w-7 h-7 border-2 rounded-full animate-spin" style={{ borderColor: "#8CFF3D40", borderTopColor: "#8CFF3D" }} />
      )}
    </div>
  );
}
