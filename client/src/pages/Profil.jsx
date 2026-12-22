import { KeyRound, LogOut } from "lucide-react";
import { api } from "../lib/api";
import { PERAN_LABEL } from "../lib/format";
import { useForm } from "../lib/useForm";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button, Card, Input, PageHeader } from "../components/ui";

export default function Profil() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const f = useForm({ lama: "", baru: "", ulang: "" });
  const submit = (e) => {
    e.preventDefault();
    if (f.values.baru !== f.values.ulang) return f.setErrors({ ulang: "Ulangi kata sandi baru dengan sama persis." });
    f.run(async (v) => { const r = await api.put("/api/auth/password", { lama: v.lama, baru: v.baru }); toast.success(r.message); f.reset(); })
      .catch((x) => !Object.keys(x.fields || {}).length && toast.error(x.message));
  };
  return (
    <>
      <PageHeader title="Profil" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-100 text-xl font-semibold text-blue-800">
              {user.nama.split(" ").map((s) => s[0]).slice(0, 2).join("")}
            </div>
            <div>
              <div className="text-lg font-semibold text-slate-900">{user.nama}</div>
              <div className="text-sm text-slate-500">{PERAN_LABEL[user.peran]} · <span className="font-mono">{user.username}</span></div>
            </div>
          </div>
          <Button variant="secondary" icon={LogOut} className="mt-6 w-full sm:w-auto" onClick={logout}>Keluar dari SIPAGU</Button>
        </Card>
        <Card className="p-5">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900"><KeyRound className="h-4 w-4" /> Ganti kata sandi</h2>
          <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
            <Input label="Kata sandi saat ini" type="password" autoComplete="current-password" required {...f.bind("lama")} />
            <Input label="Kata sandi baru" type="password" autoComplete="new-password" required {...f.bind("baru")} hint="Minimal 8 karakter." />
            <Input label="Ulangi kata sandi baru" type="password" autoComplete="new-password" required {...f.bind("ulang")} />
            <Button type="submit" loading={f.busy}>Simpan kata sandi</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
