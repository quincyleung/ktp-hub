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
        onConfirm={async () => {
          const r = await deletePost(id);
          if (r.ok && redirectTo) {
            router.replace(redirectTo);
            router.refresh(); // so the post isn't still listed there
          }
          return r.ok ? { ok: true } : { ok: false, error: r.error };
        }}
      />
    </div>
  );
}
