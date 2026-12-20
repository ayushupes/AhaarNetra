import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, CheckCircle2, FileText, Loader2, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function ScanLabel() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { jurisdiction } = useApp();

  const [categories, setCategories] = useState([]);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [ocrStatus, setOcrStatus] = useState('idle'); // idle | running | ready | error
  const [ocrMessage, setOcrMessage] = useState('');
  const [extractedRawText, setExtractedRawText] = useState('');

  const [form, setForm] = useState({
    barcode: searchParams.get('barcode') || '',
    name: '',
    brand: '',
    category_slug: 'packaged-foods',
    serving_size_g: '30',
    ingredients_raw: '',
    energy_kcal: '',
    protein_g: '',
    total_sugar_g: '',
    added_sugar_g: '',
    fiber_g: '',
    saturated_fat_g: '',
    trans_fat_g: '',
    sodium_mg: '',
    save_to_db: true,
  });

  useEffect(() => {
    api.get('/products/categories').then((res) => setCategories(res.data)).catch(() => {});
  }, []);

  const handleImagePick = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setFile(picked);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(picked));
    setOcrStatus('running');
    setOcrMessage('Running label OCR extraction (client + server validation)...');

    let clientText = '';
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      const { data } = await worker.recognize(picked);
      clientText = data?.text || '';
      await worker.terminate();
    } catch {
      clientText = '';
    }

    try {
      const fd = new FormData();
      fd.append('file', picked);
      if (clientText) fd.append('supplied_ocr_text', clientText);

      const res = await api.post('/products/scan-label', fd);
      const d = res.data;
      setExtractedRawText(d.extracted_text || clientText);
      setForm((prev) => ({
        ...prev,
        ingredients_raw: d.ingredients_raw || prev.ingredients_raw || d.extracted_text || '',
        energy_kcal: d.nutrition?.energy_kcal ?? prev.energy_kcal,
        protein_g: d.nutrition?.protein_g ?? prev.protein_g,
        total_sugar_g: d.nutrition?.total_sugar_g ?? prev.total_sugar_g,
        added_sugar_g: d.nutrition?.added_sugar_g ?? prev.added_sugar_g,
        fiber_g: d.nutrition?.fiber_g ?? prev.fiber_g,
        saturated_fat_g: d.nutrition?.saturated_fat_g ?? prev.saturated_fat_g,
        trans_fat_g: d.nutrition?.trans_fat_g ?? prev.trans_fat_g,
        sodium_mg: d.nutrition?.sodium_mg ?? prev.sodium_mg,
      }));
      setOcrStatus('ready');
      setOcrMessage(d.message || 'Review and verify extracted fields below before saving.');
    } catch (err) {
      setOcrStatus('error');
      setOcrMessage(err.response?.data?.detail || 'Could not process image; you can type or paste label values below.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
    const hasNutri = [form.energy_kcal, form.total_sugar_g, form.sodium_mg, form.saturated_fat_g].some(
      (v) => v !== '' && v !== null
    );

    const payload = {
      barcode: form.barcode.trim() || null,
      name: form.name.trim() || 'User Verified Label Product',
      brand: form.brand.trim() || 'User Submitted Brand',
      category_slug: form.category_slug,
      jurisdiction,
      serving_size_g: num(form.serving_size_g),
      ingredients_raw: form.ingredients_raw.trim() || null,
      nutrition: hasNutri
        ? {
            basis: form.category_slug === 'beverages' ? 'per_100ml' : 'per_100g',
            energy_kcal: num(form.energy_kcal),
            protein_g: num(form.protein_g),
            total_sugar_g: num(form.total_sugar_g),
            added_sugar_g: num(form.added_sugar_g),
            fiber_g: num(form.fiber_g),
            saturated_fat_g: num(form.saturated_fat_g),
            trans_fat_g: num(form.trans_fat_g),
            sodium_mg: num(form.sodium_mg),
            source_name: 'OCR + User Verified Submission',
          }
        : null,
      source_name: 'OCR + User Verified Submission',
      save_to_db: Boolean(form.save_to_db),
    };

    try {
      const res = await api.post('/products/analyze', payload);
      const savedProd = res.data.product;
      if (savedProd.barcode) {
        navigate(`/product/${savedProd.barcode}?method=ocr`);
      } else if (savedProd.id) {
        navigate(`/product/id/${savedProd.id}`);
      }
    } catch (err) {
      setOcrMessage(err.response?.data?.detail || 'Failed to analyze label.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          <FileText className="w-4 h-4" /> AI Label Scanner & Verification
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          Photograph Ingredients & Nutrition Label
        </h1>
        <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
          Upload a clear photo of the back-of-pack ingredients and nutrition panel. You always review
          and verify extracted fields before saving—missing values are never invented.
        </p>
      </div>

      {/* Upload Box */}
      <div className="card-surface rounded-3xl p-6 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#064E3B]/30 dark:border-[#34D399]/30 rounded-2xl p-8 cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition text-center gap-3">
          {ocrStatus === 'running' ? (
            <Loader2 className="w-8 h-8 animate-spin text-[#064E3B] dark:text-[#34D399]" />
          ) : (
            <div className="flex items-center gap-2 text-[#064E3B] dark:text-[#34D399]">
              <Camera className="w-6 h-6" />
              <Upload className="w-6 h-6" />
            </div>
          )}
          <div>
            <p className="font-bold text-sm">
              {file ? `Selected: ${file.name}` : 'Capture or Upload Product Label Image'}
            </p>
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
              Supports JPEG, PNG, WebP (up to 8 MB)
            </p>
          </div>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleImagePick}
            className="hidden"
          />
        </label>

        {ocrMessage && (
          <div
            role="status"
            className="flex items-start gap-2 text-xs p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{ocrMessage}</span>
          </div>
        )}

        {previewUrl && (
          <div className="grid sm:grid-cols-2 gap-4 items-start">
            <img
              src={previewUrl}
              alt="Uploaded product label preview"
              className="w-full max-h-60 object-contain rounded-xl bg-black/5 dark:bg-black/40 p-2"
            />
            {extractedRawText && (
              <div className="text-xs space-y-1">
                <p className="font-bold">Raw OCR Text Preview (Editable Below):</p>
                <p className="p-3 rounded-xl bg-black/5 dark:bg-white/5 max-h-52 overflow-y-auto whitespace-pre-wrap">
                  {extractedRawText}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Editable Verification Form */}
      <form onSubmit={handleSubmit} className="card-surface rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#059669] dark:text-[#34D399]" />
          <h2 className="text-lg font-extrabold">Verify & Correct Extracted Information</h2>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="lbl-name">Product Name *</label>
            <input
              id="lbl-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Whole Grain Oats Biscuit"
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="lbl-brand">Brand</label>
            <input
              id="lbl-brand"
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
              placeholder="Brand name"
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="lbl-cat">Category</label>
            <select
              id="lbl-cat"
              value={form.category_slug}
              onChange={(e) => setForm({ ...form, category_slug: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug} className="text-black bg-white">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="lbl-barcode">Barcode (optional)</label>
            <input
              id="lbl-barcode"
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="e.g. 890..."
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1" htmlFor="lbl-ing">
            Ingredients List (comma-separated)
          </label>
          <textarea
            id="lbl-ing"
            rows={4}
            value={form.ingredients_raw}
            onChange={(e) => setForm({ ...form, ingredients_raw: e.target.value })}
            placeholder="Paste or verify extracted ingredients e.g. Rolled Oats (60%), Sugar, Palm Oil, Emulsifier (INS 322)..."
            className="w-full px-3.5 py-2.5 rounded-xl card-surface text-sm"
          />
        </div>

        <div>
          <p className="text-xs font-bold mb-2">Nutrition Values per 100 g / 100 ml (Leave blank if unknown)</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              ['energy_kcal', 'Energy (kcal)'],
              ['total_sugar_g', 'Total Sugar (g)'],
              ['added_sugar_g', 'Added Sugar (g)'],
              ['sodium_mg', 'Sodium (mg)'],
              ['saturated_fat_g', 'Sat. Fat (g)'],
              ['trans_fat_g', 'Trans Fat (g)'],
              ['protein_g', 'Protein (g)'],
              ['fiber_g', 'Fiber (g)'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block font-semibold mb-1" htmlFor={`nut-${key}`}>{label}</label>
                <input
                  id={`nut-${key}`}
                  type="number"
                  step="any"
                  min="0"
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl card-surface"
                />
              </div>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={form.save_to_db}
            onChange={(e) => setForm({ ...form, save_to_db: e.target.checked })}
          />
          <span>Save verified label with timestamp and source attribution to local product database</span>
        </label>

        <button
          type="submit"
          className="w-full sm:w-auto px-8 py-3 rounded-2xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm hover:opacity-95 transition"
        >
          Analyze Verified Label
        </button>
      </form>
    </div>
  );
}
