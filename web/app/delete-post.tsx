"use client";

import { useRouter } from "next/navigation";
import { ConfirmAction } from "./confirm-action";
import { deletePost } from "./post-actions";

export default function DeletePost({ id, redirectTo }: { id: string; redirectTo?: string }) {
  const router = useRouter();
  return (
    <div className="mt-6">
      <ConfirmAction
        label="Delete post"
        question="Delete this post?"
        detail="Anyone who already got the notification keeps it."
        onConfirm={async () => {
          const r = await deletePost(id);
          if (r.ok && redirectTo) router.replace(redirectTo);
          return r.ok ? { ok: true } : { ok: false, error: r.error };
        }}
      />
    </div>
  );
}
