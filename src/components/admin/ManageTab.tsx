"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { formatWhatsappNumber } from "@/lib/constants";
import { useToast } from "@/components/ui/ToastProvider";
import type { DdaYear, OpdAgency } from "@/types/dda";

interface ManageTabProps {
  years: DdaYear[];
  agencies: OpdAgency[];
  onRefresh: () => Promise<void>;
}

export default function ManageTab({
  years,
  agencies,
  onRefresh,
}: ManageTabProps) {
  const toast = useToast();

  const [agencySearch, setAgencySearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal Tambah Tahun Baru
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const maxYear = years.reduce((m, y) => Math.max(m, y.year), 2026);
  const [newYearNum, setNewYearNum] = useState(maxYear + 1);
  const [newYearLabel, setNewYearLabel] = useState(
    `Kabupaten Klaten Dalam Angka ${maxYear + 1}`
  );
  const [setNewYearActive, setSetNewYearActive] = useState(false);
  const [copyFromYearId, setCopyFromYearId] = useState(
    years.find((y) => y.is_active)?.id ?? years[0]?.id ?? ""
  );
  const [copyTablesChecked, setCopyTablesChecked] = useState(true);
  const [creatingYear, setCreatingYear] = useState(false);

  // Modal Tambah / Edit Dinas
  const [agencyModalOpen, setAgencyModalOpen] = useState(false);
  const [editingAgency, setEditingAgency] = useState<OpdAgency | null>(null);
  const [agName, setAgName] = useState("");
  const [agPicName, setAgPicName] = useState("");
  const [agPicWa, setAgPicWa] = useState("");
  const [agCode, setAgCode] = useState("");
  const [agActive, setAgActive] = useState(true);
  const [savingAgency, setSavingAgency] = useState(false);

  const activeYear = years.find((y) => y.is_active) ?? years[0] ?? null;

  const filteredAgencies = useMemo(() => {
    const q = agencySearch.trim().toLowerCase();
    if (!q) return agencies;
    return agencies.filter((a) =>
      `${a.name} ${a.access_code} ${a.pic_name} ${a.pic_whatsapp}`
        .toLowerCase()
        .includes(q)
    );
  }, [agencies, agencySearch]);

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingYear(true);
    try {
      const res = await fetch("/api/admin/years", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: Number(newYearNum),
          label: newYearLabel.trim(),
          is_active: setNewYearActive,
          copyFromYearId: copyTablesChecked ? copyFromYearId || null : null,
        }),
      });
      const data = (await res.json()) as {
        copiedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error("Gagal membuka tahun baru", data.error);
        return;
      }
      toast.success(
        `Tahun DDA ${newYearNum} berhasil ditambahkan`,
        data.copiedCount
          ? `${data.copiedCount} master tabel berhasil disalin dari tahun sebelumnya.`
          : "Tahun baru siap diisi daftar tabel."
      );
      setYearModalOpen(false);
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan saat membuat tahun DDA.");
    } finally {
      setCreatingYear(false);
    }
  };

  const handleActivateYear = async (yearObj: DdaYear) => {
    setBusyId(yearObj.id);
    try {
      const res = await fetch(`/api/admin/years/${yearObj.id}`, {
        method: "PATCH",
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error("Gagal mengaktifkan tahun", d.error);
        return;
      }
      toast.success(`Tahun DDA ${yearObj.year} ditetapkan sebagai Tahun Aktif`);
      await onRefresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setBusyId(null);
    }
  };

  const openAddAgencyModal = () => {
    setEditingAgency(null);
    setAgName("");
    setAgPicName("");
    setAgPicWa("");
    setAgCode("");
    setAgActive(true);
    setAgencyModalOpen(true);
  };

  const openEditAgencyModal = (ag: OpdAgency) => {
    setEditingAgency(ag);
    setAgName(ag.name);
    setAgPicName(ag.pic_name);
    setAgPicWa(ag.pic_whatsapp);
    setAgCode(ag.access_code);
    setAgActive(ag.is_active);
    setAgencyModalOpen(true);
  };

  const handleSaveAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAgency(true);
    try {
      const url = editingAgency
        ? `/api/admin/agencies/${editingAgency.id}`
        : "/api/admin/agencies";
      const method = editingAgency ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: agName.trim(),
          pic_name: agPicName.trim(),
          pic_whatsapp: agPicWa.trim(),
          access_code: agCode.trim() || undefined,
          is_active: agActive,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error("Gagal menyimpan data Dinas/OPD", data.error);
        return;
      }
      toast.success(
        editingAgency
          ? "Data Dinas/OPD diperbarui"
          : "Dinas/OPD baru berhasil ditambahkan"
      );
      setAgencyModalOpen(false);
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan.");
    } finally {
      setSavingAgency(false);
    }
  };

  const handleRegenerateCode = async (ag: OpdAgency) => {
    setBusyId(ag.id);
    try {
      const res = await fetch(`/api/admin/agencies/${ag.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_code" }),
      });
      const data = (await res.json()) as {
        agency?: OpdAgency;
        error?: string;
      };
      if (!res.ok) {
        toast.error("Gagal mengacak kode akses", data.error);
        return;
      }
      toast.success(
        `Kode akses baru: ${data.agency?.access_code}`,
        `Berlaku untuk ${ag.name}.`
      );
      await onRefresh();
    } catch {
      toast.error("Kesalahan jaringan.");
    } finally {
      setBusyId(null);
    }
  };

  const buildWhatsappInvitation = (ag: OpdAgency) => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const directLink = `${origin}/upload/${encodeURIComponent(
      ag.slug
    )}?code=${encodeURIComponent(ag.access_code)}`;
    const yearTxt = activeYear?.year ?? 2026;

    return [
      `Yth. Bapak/Ibu PIC Data *${ag.name}*`,
      "",
      `Salam Statistik. Sehubungan dengan penyusunan publikasi *Kabupaten Klaten Dalam Angka ${yearTxt}*, mohon perkenan Bapak/Ibu untuk mengunggah berkas data Excel melalui Portal SIM-DDA BPS Kabupaten Klaten:`,
      "",
      `🔗 Link Unggah Langsung: ${directLink}`,
      `🔑 Kode Akses: *${ag.access_code}*`,
      "",
      "Template Excel standar (26 Kecamatan / 12 Bulan) juga tersedia langsung di dalam portal tersebut. Terima kasih atas kerja samanya.",
      "",
      "_Bagian IPDS — BPS Kabupaten Klaten_",
    ].join("\n");
  };

  const handleCopyWaMessage = async (ag: OpdAgency) => {
    const text = buildWhatsappInvitation(ag);
    try {
      await navigator.clipboard.writeText(text);
      toast.success(
        "Link & Kode WA disalin!",
        `Tinggal tempel (Ctrl+V) ke chat WhatsApp ${ag.name}.`
      );
    } catch {
      toast.error("Gagal menyalin ke clipboard.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Bagian 1: Manajemen Tahun DDA */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-[#005BAA]">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Manajemen Tahun Publikasi DDA
              </h2>
              <p className="text-xs text-slate-500">
                Buka tahun DDA baru (2027, 2028, dst.) dan salin daftar master
                tabel dari tahun sebelumnya secara otomatis.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const nextY =
                years.reduce((m, y) => Math.max(m, y.year), 2026) + 1;
              setNewYearNum(nextY);
              setNewYearLabel(`Kabupaten Klaten Dalam Angka ${nextY}`);
              setCopyFromYearId(activeYear?.id ?? years[0]?.id ?? "");
              setYearModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#004889]"
          >
            <Plus className="h-4 w-4" />
            Tambah Tahun Baru
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {years.map((y) => (
            <div
              key={y.id}
              className={`flex items-center justify-between rounded-xl border p-4 ${
                y.is_active
                  ? "border-[#005BAA]/40 bg-sky-50/50"
                  : "border-slate-200 bg-slate-50/50"
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-code text-base font-extrabold text-slate-900">
                    {y.year}
                  </span>
                  {y.is_active ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      Aktif
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      Arsip
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-600">{y.label}</p>
              </div>

              {!y.is_active && (
                <button
                  type="button"
                  disabled={busyId === y.id}
                  onClick={() => void handleActivateYear(y)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA] disabled:opacity-50"
                >
                  Jadikan Aktif
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Bagian 2: Manajemen Dinas / OPD & Kode Akses Pola B */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F2942] text-sky-300">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daftar Dinas / OPD &amp; Kode Akses Portal ({agencies.length}{" "}
                instansi)
              </h2>
              <p className="text-xs text-slate-500">
                Salin pesan WhatsApp berisi link unggah langsung + kode akses unik
                tanpa password untuk tiap dinas.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={agencySearch}
                onChange={(e) => setAgencySearch(e.target.value)}
                placeholder="Cari dinas / kode..."
                className="rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[#005BAA]"
              />
            </div>

            <button
              type="button"
              onClick={openAddAgencyModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#004889]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Dinas
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Nama Dinas / OPD</th>
                <th className="w-32 px-4 py-3 font-semibold">Kode Akses</th>
                <th className="w-48 px-4 py-3 font-semibold">PIC &amp; WhatsApp</th>
                <th className="w-24 px-4 py-3 font-semibold">Status</th>
                <th className="w-80 px-4 py-3 text-right font-semibold">
                  Aksi Cepat
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAgencies.map((ag) => {
                const waNum = formatWhatsappNumber(ag.pic_whatsapp);
                const waUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(
                  buildWhatsappInvitation(ag)
                )}`;
                return (
                  <tr key={ag.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{ag.name}</p>
                      <p className="font-mono-code text-[11px] text-slate-400">
                        /upload/{ag.slug}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-code inline-block rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold tracking-wider text-[#005BAA]">
                        {ag.access_code}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">
                        {ag.pic_name || "—"}
                      </p>
                      <p className="font-mono-code text-[11px] text-slate-500">
                        {ag.pic_whatsapp || "Belum diisi"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          ag.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {ag.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyWaMessage(ag)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Copy className="h-3 w-3" />
                          Salin Link/Kode WA
                        </button>
                        {waNum && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka langsung di WhatsApp"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <ExternalLink className="h-3 w-3" />
                            WA
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={busyId === ag.id}
                          onClick={() => void handleRegenerateCode(ag)}
                          title="Acak ulang kode akses dinas"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-amber-400 hover:text-amber-700 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              busyId === ag.id ? "animate-spin" : ""
                            }`}
                          />
                          Acak Kode
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditAgencyModal(ag)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#005BAA] hover:text-[#005BAA]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah Tahun DDA Baru */}
      {yearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">Buka Tahun Publikasi DDA Baru</h3>
              <button
                type="button"
                onClick={() => setYearModalOpen(false)}
                aria-label="Tutup modal tahun baru"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateYear} className="space-y-4 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Tahun Publikasi *
                </label>
                <input
                  type="number"
                  required
                  min={2020}
                  max={2100}
                  value={newYearNum}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setNewYearNum(y);
                    setNewYearLabel(`Kabupaten Klaten Dalam Angka ${y}`);
                  }}
                  className="font-mono-code w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold outline-none focus:border-[#005BAA]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Label Publikasi *
                </label>
                <input
                  type="text"
                  required
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <label className="flex cursor-pointer items-start gap-2.5 select-none">
                  <input
                    type="checkbox"
                    checked={copyTablesChecked}
                    onChange={(e) => setCopyTablesChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#005BAA]"
                  />
                  <span>
                    <strong className="block text-slate-900">
                      Salin Master Tabel dari Tahun Sebelumnya
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      Seluruh daftar tabel &amp; PJ disalin otomatis dengan status
                      InDesign direset ke Belum Dientri.
                    </span>
                  </span>
                </label>

                {copyTablesChecked && (
                  <select
                    value={copyFromYearId}
                    onChange={(e) => setCopyFromYearId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none"
                  >
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        Salin dari Tahun {y.year} ({y.label})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={setNewYearActive}
                  onChange={(e) => setSetNewYearActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#005BAA]"
                />
                <span className="font-semibold text-slate-700">
                  Langsung jadikan sebagai Tahun DDA Aktif
                </span>
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setYearModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingYear}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-4 py-2 font-semibold text-white hover:bg-[#004889] disabled:opacity-50"
                >
                  {creatingYear && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Tahun Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Dinas */}
      {agencyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F2942] px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">
                {editingAgency ? "Edit Dinas / OPD" : "Tambah Dinas / OPD Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setAgencyModalOpen(false)}
                aria-label="Tutup modal dinas"
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAgency} className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nama Dinas / Instansi *
                </label>
                <input
                  type="text"
                  required
                  value={agName}
                  onChange={(e) => setAgName(e.target.value)}
                  placeholder="Contoh: Dinas Kesehatan Kabupaten Klaten"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama PIC
                  </label>
                  <input
                    type="text"
                    value={agPicName}
                    onChange={(e) => setAgPicName(e.target.value)}
                    placeholder="Nama operator dinas"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor WhatsApp PIC
                  </label>
                  <input
                    type="tel"
                    value={agPicWa}
                    onChange={(e) => setAgPicWa(e.target.value)}
                    placeholder="62812..."
                    className="font-mono-code w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#005BAA]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Kode Akses Singkat (kosongkan untuk otomatis)
                </label>
                <input
                  type="text"
                  value={agCode}
                  onChange={(e) => setAgCode(e.target.value.toUpperCase())}
                  placeholder="Contoh: DINKES26"
                  className="font-mono-code w-full rounded-lg border border-slate-300 px-3 py-2 font-bold uppercase outline-none focus:border-[#005BAA]"
                />
              </div>

              {editingAgency && (
                <label className="flex cursor-pointer items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    checked={agActive}
                    onChange={(e) => setAgActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#005BAA]"
                  />
                  <span className="font-semibold text-slate-700">
                    Dinas Aktif (diizinkan mengunggah berkas)
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAgencyModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAgency}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#005BAA] px-4 py-2 font-semibold text-white hover:bg-[#004889] disabled:opacity-50"
                >
                  {savingAgency && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Dinas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
