import { useState, useEffect, useRef } from "react";
import { supabase } from "./lib/supabase.js";
import { Plus, Trash2, Camera, Settings, Lock, Pencil, ChefHat, Check, UtensilsCrossed } from "lucide-react";

const COLORS = {
  cream: "#FBF6EA",
  creamDeep: "#EFE6C8",
  wood: "#2F4A2E",
  woodSoft: "#6B8A64",
  pepper: "#C1392B",
  pepperDeep: "#8C2416",
  herb: "#3F6B4A",
  line: "#DCD0AE",
  card: "#FFFDF7",
};

const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;0,9..144,900;1,9..144,500;1,9..144,600&family=Inter:wght@400;500;600;700&display=swap');`;

const DEFAULT_CATEGORIES = [
  { id: "prato-do-dia", label: "Prato do Dia" },
  { id: "mais-pedidos", label: "Mais Pedidos" },
  { id: "prato-executivo", label: "Prato Executivo" },
  { id: "bebidas", label: "Bebidas" },
  { id: "sobremesa", label: "Sobremesa" },
];

const SEED_PRODUCTS = [
  { id: "seed-tropeiro", name: "Feijão Tropeiro com Linguiça", category: "prato-do-dia", price: 28, description: "Feijão tropeiro caseiro com linguiça, torresmo e couve.", photo: "", available: true, removable: ["Cebola", "Bacon"], extras: [{ name: "Ovo frito", price: 3 }, { name: "Torresmo extra", price: 5 }] },
  { id: "seed-frango-caipira", name: "Frango Caipira com Quiabo", category: "mais-pedidos", price: 32, description: "Frango caipira cozido lentamente com quiabo e temperos da roça.", photo: "", available: true, removable: ["Quiabo", "Pimenta"], extras: [{ name: "Arroz extra", price: 4 }] },
  { id: "seed-carne-panela", name: "Carne de Panela com Mandioca", category: "prato-executivo", price: 30, description: "Carne bem macia cozida no tempero caseiro, acompanha mandioca.", photo: "", available: true, removable: ["Cebola", "Pimentão"], extras: [] },
  { id: "seed-arroz", name: "Arroz Soltinho", category: "prato-executivo", price: 8, description: "Porção de arroz branco soltinho.", photo: "", available: true, removable: [], extras: [] },
  { id: "seed-couve", name: "Couve Refogada", category: "prato-executivo", price: 6, description: "Couve fresquinha refogada no alho.", photo: "", available: true, removable: ["Alho"], extras: [] },
  { id: "seed-suco", name: "Suco de Maracujá Natural", category: "bebidas", price: 7, description: "Suco natural feito na hora.", photo: "", available: true, removable: ["Açúcar"], extras: [] },
  { id: "seed-doce-leite", name: "Doce de Leite com Queijo", category: "sobremesa", price: 9, description: "Doce de leite cremoso com queijo minas.", photo: "", available: true, removable: [], extras: [] },
];

const DEFAULT_SETTINGS = {
  business_name: "Pimenta Caipira",
  tagline: "Comida caseira, feita com carinho",
  whatsapp_number: "5511999999999",
  pin: "1234",
  origin_cep: "03633-000",
  extra_message: "Muito obrigada pelo pedido! Já te respondo com a confirmação em breve.",
  logo: "",
};

function currency(v) {
  const n = Number(v) || 0;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function numOr0(v) { const n = parseFloat(v); return isNaN(n) ? 0 : n; }

const UNITS = [
  { id: "g", label: "gramas (g)" },
  { id: "ml", label: "mililitros (ml)" },
  { id: "un", label: "unidade" },
];

function costPerBaseUnit(ing) {
  const qty = numOr0(ing.package_qty);
  if (qty <= 0) return 0;
  return numOr0(ing.package_price) / qty;
}

function computeProduct(product, pantry, rateioFixo) {
  const ingredientsCost = (product.items || []).reduce((sum, item) => {
    const ing = pantry.find((p) => p.id === item.ingredientId);
    if (!ing) return sum;
    return sum + costPerBaseUnit(ing) * numOr0(item.qty);
  }, 0);
  const extra = numOr0(product.extra_cost);
  const totalCost = ingredientsCost + rateioFixo + extra;
  const yield_ = Math.max(1, numOr0(product.yield) || 1);
  const costPerUnit = totalCost / yield_;
  const price = numOr0(product.price);
  const profitPerUnit = price - costPerUnit;
  return { ingredientsCost, totalCost, costPerUnit, profitPerUnit, yield: yield_ };
}

async function compressImage(file, maxWidth = 700, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const DEFAULT_FIXED_COSTS = {
  gas: "", agua: "", luz: "", entrega: "", outros: "", batches_per_month: "",
  gas_helper: { botijaoPrice: "", batchesPerBotijao: "" },
  agua_helper: { billValue: "", percentUse: "" },
  luz_helper: { kwhPrice: "", appliances: [] },
};

export default function App() {
  const [products, setProducts] = useState(null);
  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [pantry, setPantry] = useState([]);
  const [fixedCosts, setFixedCosts] = useState(DEFAULT_FIXED_COSTS);
  const [loaded, setLoaded] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);

  useEffect(() => {
    (async () => {
      let p = [];
      let s = DEFAULT_SETTINGS;
      let cats = DEFAULT_CATEGORIES;
      let pantryData = [];
      let fc = DEFAULT_FIXED_COSTS;

      try {
        const { data } = await supabase.from("pimenta_products").select("*");
        p = data || [];
      } catch (e) {}

      try {
        const { data } = await supabase.from("pimenta_settings").select("*").eq("id", 1).single();
        if (data) s = { ...DEFAULT_SETTINGS, ...data };
        else await supabase.from("pimenta_settings").upsert({ ...DEFAULT_SETTINGS, id: 1 });
      } catch (e) {}

      try {
        const { data } = await supabase.from("pimenta_categories").select("*").order("id");
        if (data && data.length > 0) cats = data;
        else await supabase.from("pimenta_categories").upsert(DEFAULT_CATEGORIES);
      } catch (e) {}

      try {
        const { data } = await supabase.from("pimenta_pantry").select("*");
        pantryData = data || [];
      } catch (e) {}

      try {
        const { data } = await supabase.from("pimenta_fixed_costs").select("*").eq("id", 1).single();
        if (data) fc = { ...DEFAULT_FIXED_COSTS, ...data };
        else await supabase.from("pimenta_fixed_costs").upsert({ ...DEFAULT_FIXED_COSTS, id: 1 });
      } catch (e) {}

      if (p.length === 0) {
        try {
          await supabase.from("pimenta_products").upsert(SEED_PRODUCTS);
          p = SEED_PRODUCTS;
        } catch (e) {}
      }

      setProducts(p); setSettings(s); setCategories(cats); setPantry(pantryData); setFixedCosts(fc); setLoaded(true);
    })();
  }, []);

  const persistProducts = async (next) => {
    const removedIds = products.filter((p) => !next.some((n) => n.id === p.id)).map((p) => p.id);
    setProducts(next);
    try {
      if (removedIds.length > 0) await supabase.from("pimenta_products").delete().in("id", removedIds);
      if (next.length > 0) await supabase.from("pimenta_products").upsert(next);
    } catch (e) {}
  };
  const persistSettings = async (next) => {
    setSettings(next);
    try { await supabase.from("pimenta_settings").upsert({ ...next, id: 1 }); } catch (e) {}
  };
  const persistCategories = async (next) => {
    const removedIds = categories.filter((c) => !next.some((n) => n.id === c.id)).map((c) => c.id);
    setCategories(next);
    try {
      if (removedIds.length > 0) await supabase.from("pimenta_categories").delete().in("id", removedIds);
      if (next.length > 0) await supabase.from("pimenta_categories").upsert(next);
    } catch (e) {}
  };
  const persistPantry = async (next) => {
    const removedIds = pantry.filter((p) => !next.some((n) => n.id === p.id)).map((p) => p.id);
    setPantry(next);
    try {
      if (removedIds.length > 0) await supabase.from("pimenta_pantry").delete().in("id", removedIds);
      if (next.length > 0) await supabase.from("pimenta_pantry").upsert(next);
    } catch (e) {}
  };
  const persistFixedCosts = async (next) => {
    setFixedCosts(next);
    try { await supabase.from("pimenta_fixed_costs").upsert({ ...next, id: 1 }); } catch (e) {}
  };


  if (!loaded) {
    return <div style={{ background: COLORS.cream, minHeight: "100vh" }} className="flex items-center justify-center"><style>{FONT_IMPORT}</style><p style={{ color: COLORS.woodSoft }}>Carregando...</p></div>;
  }

  return (
    <div style={{ background: COLORS.cream, minHeight: "100vh", fontFamily: "Inter, sans-serif" }}>
      <style>{FONT_IMPORT}</style>
      <div style={{ background: COLORS.wood, borderBottom: `3px solid ${COLORS.pepper}` }} className="px-4 py-4 flex items-center gap-2">
        {settings.logo ? <img src={settings.logo} alt="" style={{ width: 30, height: 30, objectFit: "contain", borderRadius: 6, background: COLORS.cream }} /> : <ChefHat size={20} style={{ color: COLORS.pepper }} />}
        <div>
          <p style={{ fontFamily: "Fraunces, serif", color: COLORS.cream, fontSize: "1.1rem", fontWeight: 700 }}>{settings.business_name}</p>
          <p style={{ color: "#E8B99A", fontSize: "0.68rem" }}>Painel administrativo</p>
        </div>
      </div>

      {!unlocked ? (
        <PinGate settings={settings} pinInput={pinInput} setPinInput={setPinInput} pinError={pinError} onSubmit={() => {
          if (pinInput === settings.pin) { setUnlocked(true); setPinError(false); } else setPinError(true);
        }} />
      ) : (
        <Admin products={products} setProducts={persistProducts} settings={settings} setSettings={persistSettings} categories={categories} setCategories={persistCategories} pantry={pantry} setPantry={persistPantry} fixedCosts={fixedCosts} setFixedCosts={persistFixedCosts} />
      )}
    </div>
  );
}

function PinGate({ settings, pinInput, setPinInput, pinError, onSubmit }) {
  return (
    <div className="max-w-sm mx-auto mt-16 px-6 text-center">
      <Lock size={32} style={{ color: COLORS.woodSoft }} className="mx-auto mb-3" />
      <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="text-xl font-bold mb-1">Entrar no painel</p>
      <p style={{ color: COLORS.woodSoft }} className="text-sm mb-4">Digite o PIN para gerenciar pratos e disponibilidade.</p>
      <input type="password" inputMode="numeric" value={pinInput} onChange={(e) => setPinInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onSubmit()} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full text-center text-lg tracking-widest border rounded-xl py-2.5 mb-2 outline-none" placeholder="PIN" />
      {pinError && <p style={{ color: COLORS.pepperDeep }} className="text-xs mb-2">PIN incorreto. Tente de novo.</p>}
      <button onClick={onSubmit} style={{ background: COLORS.pepper, color: "#fff" }} className="w-full rounded-xl py-2.5 font-semibold">Entrar</button>
      <p style={{ color: COLORS.woodSoft }} className="text-[11px] mt-3">PIN padrão: {settings.pin}.</p>
    </div>
  );
}

function Admin({ products, setProducts, settings, setSettings, categories, setCategories, pantry, setPantry, fixedCosts, setFixedCosts }) {
  const totalFixedMonthly = numOr0(fixedCosts.gas) + numOr0(fixedCosts.agua) + numOr0(fixedCosts.luz) + numOr0(fixedCosts.entrega) + numOr0(fixedCosts.outros);
  const batches = Math.max(0, numOr0(fixedCosts.batches_per_month));
  const rateioFixo = batches > 0 ? totalFixedMonthly / batches : 0;

  const [tab, setTab] = useState("produtos");
  const [editing, setEditing] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [savedFlash, setSavedFlash] = useState(false);

  const startNew = () => setEditing({ id: uid(), name: "", category: "pratos", price: "", description: "", photo: "", available: true, removable: [], extras: [], items: [], yield: "1", extra_cost: "", sold: 0, isNew: true });
  const startEdit = (p) => setEditing({ removable: [], extras: [], items: [], yield: "1", extra_cost: "", sold: 0, ...p, isNew: false });

  const handlePhoto = async (file) => {
    if (!file) return;
    setUploading(true);
    try { const dataUrl = await compressImage(file); setEditing((e) => ({ ...e, photo: dataUrl })); } catch (e) {}
    setUploading(false);
  };

  const saveProduct = () => {
    if (!editing.name || !editing.price) return;
    const clean = { ...editing, price: parseFloat(editing.price) || 0 };
    delete clean.isNew;
    const exists = products.some((p) => p.id === clean.id);
    setProducts(exists ? products.map((p) => (p.id === clean.id ? clean : p)) : [...products, clean]);
    setEditing(null);
  };
  const removeProduct = (id) => setProducts(products.filter((p) => p.id !== id));
  const toggleAvailable = (id) => setProducts(products.map((p) => (p.id === id ? { ...p, available: !p.available } : p)));
  const saveSettings = () => { setSettings(settingsDraft); setSavedFlash(true); setTimeout(() => setSavedFlash(false), 1800); };

  const [newRemovable, setNewRemovable] = useState("");
  const addRemovable = () => {
    if (!newRemovable.trim()) return;
    setEditing((e) => ({ ...e, removable: [...(e.removable || []), newRemovable.trim()] }));
    setNewRemovable("");
  };
  const removeRemovable = (name) => setEditing((e) => ({ ...e, removable: e.removable.filter((r) => r !== name) }));

  const [newExtraName, setNewExtraName] = useState("");
  const [newExtraPrice, setNewExtraPrice] = useState("");
  const addExtra = () => {
    if (!newExtraName.trim()) return;
    setEditing((e) => ({ ...e, extras: [...(e.extras || []), { name: newExtraName.trim(), price: parseFloat(newExtraPrice) || 0 }] }));
    setNewExtraName(""); setNewExtraPrice("");
  };
  const removeExtra = (name) => setEditing((e) => ({ ...e, extras: e.extras.filter((x) => x.name !== name) }));

  const addDishItem = () => setEditing((e) => ({ ...e, items: [...(e.items || []), { ingredientId: pantry[0]?.id || "", qty: "" }] }));
  const updateDishItem = (idx, patch) => setEditing((e) => { const items = [...e.items]; items[idx] = { ...items[idx], ...patch }; return { ...e, items }; });
  const removeDishItem = (idx) => setEditing((e) => ({ ...e, items: e.items.filter((_, i) => i !== idx) }));

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      <div className="flex gap-2 mb-5 flex-wrap">
        <button onClick={() => setTab("produtos")} style={{ background: tab === "produtos" ? COLORS.wood : "transparent", color: tab === "produtos" ? COLORS.cream : COLORS.woodSoft, border: `1px solid ${COLORS.wood}` }} className="rounded-full px-3.5 py-1.5 text-sm font-medium">Pratos</button>
        <button onClick={() => setTab("custos")} style={{ background: tab === "custos" ? COLORS.wood : "transparent", color: tab === "custos" ? COLORS.cream : COLORS.woodSoft, border: `1px solid ${COLORS.wood}` }} className="rounded-full px-3.5 py-1.5 text-sm font-medium">O que eu gasto</button>
        <button onClick={() => setTab("resumo")} style={{ background: tab === "resumo" ? COLORS.wood : "transparent", color: tab === "resumo" ? COLORS.cream : COLORS.woodSoft, border: `1px solid ${COLORS.wood}` }} className="rounded-full px-3.5 py-1.5 text-sm font-medium">Como estou indo</button>
        <button onClick={() => setTab("secoes")} style={{ background: tab === "secoes" ? COLORS.wood : "transparent", color: tab === "secoes" ? COLORS.cream : COLORS.woodSoft, border: `1px solid ${COLORS.wood}` }} className="rounded-full px-3.5 py-1.5 text-sm font-medium">Seções</button>
        <button onClick={() => setTab("config")} style={{ background: tab === "config" ? COLORS.wood : "transparent", color: tab === "config" ? COLORS.cream : COLORS.woodSoft, border: `1px solid ${COLORS.wood}` }} className="rounded-full px-3.5 py-1.5 text-sm font-medium flex items-center gap-1"><Settings size={13} /> Configurações</button>
      </div>

      {tab === "produtos" && !editing && (
        <>
          <button onClick={startNew} style={{ background: COLORS.pepper, color: "#fff" }} className="w-full rounded-2xl py-3 font-semibold mb-4 flex items-center justify-center gap-2"><Plus size={16} /> Novo prato</button>
          {products.length === 0 && <p style={{ color: COLORS.woodSoft }} className="text-sm text-center py-8">Nenhum prato cadastrado ainda.</p>}
          <div className="space-y-2.5">
            {products.map((p) => {
              const cat = categories.find((c) => c.id === p.category);
              const calc = computeProduct(p, pantry, rateioFixo);
              const hasCost = (p.items || []).length > 0 || numOr0(p.extra_cost) > 0;
              return (
                <div key={p.id} style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl p-2.5 flex items-center gap-3">
                  <div style={{ background: COLORS.creamDeep }} className="w-14 h-14 rounded-xl overflow-hidden shrink-0 flex items-center justify-center">
                    {p.photo ? <img src={p.photo} className="w-full h-full object-cover" /> : <UtensilsCrossed size={20} style={{ color: COLORS.woodSoft }} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p style={{ color: COLORS.wood, fontFamily: "Fraunces, serif" }} className="text-sm font-semibold truncate">{p.name}</p>
                    <p style={{ color: COLORS.pepperDeep }} className="text-xs font-semibold">{currency(p.price)}</p>
                    {hasCost && (
                      <p style={{ color: calc.profitPerUnit >= 0 ? "#3A7A3A" : COLORS.pepperDeep }} className="text-[11px] font-semibold">
                        {calc.profitPerUnit >= 0 ? "Lucro: " : "Prejuízo: "}{currency(calc.profitPerUnit)} por prato
                      </p>
                    )}
                  </div>
                  <button onClick={() => toggleAvailable(p.id)} style={{ background: p.available ? "#DCEEDC" : "#F1E2E2", color: p.available ? "#3A7A3A" : COLORS.pepperDeep }} className="text-[10px] font-semibold px-2 py-1 rounded-full shrink-0">{p.available ? "Disponível" : "Pausado"}</button>
                  <button onClick={() => startEdit(p)} style={{ color: COLORS.woodSoft }}><Pencil size={16} /></button>
                  <button onClick={() => removeProduct(p.id)} style={{ color: COLORS.pepperDeep }}><Trash2 size={16} /></button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === "produtos" && editing && (
        <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl p-4">
          <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="font-bold mb-3">{editing.isNew ? "Novo prato" : "Editar prato"}</p>

          <div onClick={() => fileRef.current?.click()} style={{ background: COLORS.creamDeep, borderColor: COLORS.line }} className="border rounded-xl aspect-square w-28 mx-auto mb-4 flex items-center justify-center overflow-hidden cursor-pointer">
            {uploading ? <span style={{ color: COLORS.woodSoft }} className="text-xs">Enviando...</span> : editing.photo ? <img src={editing.photo} className="w-full h-full object-cover" /> : <Camera size={22} style={{ color: COLORS.woodSoft }} />}
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handlePhoto(e.target.files[0])} />

          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Nome do prato</label>
          <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Ex: Feijão tropeiro com linguiça" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />

          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Categoria</label>
          <div className="flex gap-1.5 mb-3 flex-wrap">
            {categories.map((c) => (
              <button key={c.id} onClick={() => setEditing({ ...editing, category: c.id })} style={{ background: editing.category === c.id ? COLORS.pepper : COLORS.creamDeep, color: editing.category === c.id ? "#fff" : COLORS.wood }} className="rounded-full px-2.5 py-1 text-xs font-medium">{c.label}</button>
            ))}
          </div>

          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Preço (R$)</label>
          <input type="number" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} placeholder="0,00" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />

          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Descrição (opcional)</label>
          <textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="Ex: Arroz, feijão, linguiça, couve e torresmo" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-4 text-sm outline-none resize-none" rows={2} />

          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium mb-1 block">Ingredientes que dá pra tirar (ex: cebola, pimenta...)</label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(editing.removable || []).map((name) => (
              <span key={name} style={{ background: COLORS.creamDeep, color: COLORS.wood }} className="text-xs rounded-full px-2.5 py-1 flex items-center gap-1">
                {name} <button onClick={() => removeRemovable(name)} style={{ color: COLORS.pepperDeep }}>×</button>
              </span>
            ))}
          </div>
          <div className="flex gap-1.5 mb-4">
            <input value={newRemovable} onChange={(e) => setNewRemovable(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addRemovable()} placeholder="Ex: cebola" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-lg px-2 py-1.5 text-xs outline-none" />
            <button onClick={addRemovable} style={{ background: COLORS.herb, color: "#fff" }} className="rounded-lg px-3 text-xs font-semibold">Add</button>
          </div>

          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium mb-1 block">Adicionais/extras (com preço)</label>
          <div className="space-y-1.5 mb-2">
            {(editing.extras || []).map((extra) => (
              <div key={extra.name} style={{ background: COLORS.creamDeep }} className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs">
                <span style={{ color: COLORS.wood }}>{extra.name} — {currency(extra.price)}</span>
                <button onClick={() => removeExtra(extra.name)} style={{ color: COLORS.pepperDeep }}>×</button>
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 mb-4">
            <input value={newExtraName} onChange={(e) => setNewExtraName(e.target.value)} placeholder="Ex: Ovo frito" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-lg px-2 py-1.5 text-xs outline-none" />
            <input type="number" value={newExtraPrice} onChange={(e) => setNewExtraPrice(e.target.value)} placeholder="R$" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-16 border rounded-lg px-2 py-1.5 text-xs outline-none" />
            <button onClick={addExtra} style={{ background: COLORS.herb, color: "#fff" }} className="rounded-lg px-3 text-xs font-semibold">Add</button>
          </div>

          <div style={{ background: COLORS.creamDeep }} className="rounded-xl p-3 mb-4">
            <label style={{ color: COLORS.wood }} className="text-xs font-bold mb-1.5 block">O que você gastou pra fazer esse prato?</label>
            <p style={{ color: COLORS.woodSoft }} className="text-[11px] mb-2">Escolha os ingredientes que você já cadastrou em "O que eu gasto" e a quantidade usada.</p>
            {pantry.length === 0 && (
              <p style={{ color: COLORS.pepperDeep }} className="text-xs mb-2">Você ainda não cadastrou nenhum ingrediente. Vá na aba "O que eu gasto" primeiro.</p>
            )}
            <div className="space-y-2 mb-2">
              {(editing.items || []).map((item, idx) => {
                const ing = pantry.find((p) => p.id === item.ingredientId);
                return (
                  <div key={idx} className="flex gap-1.5 items-center">
                    <select value={item.ingredientId} onChange={(e) => updateDishItem(idx, { ingredientId: e.target.value })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-lg px-2 py-1.5 text-xs outline-none bg-white">
                      {pantry.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <input type="number" value={item.qty} onChange={(e) => updateDishItem(idx, { qty: e.target.value })} placeholder={ing?.unit === "un" ? "qtd" : ing?.unit || "qtd"} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-16 border rounded-lg px-2 py-1.5 text-xs outline-none" />
                    <button onClick={() => removeDishItem(idx)} style={{ color: COLORS.pepperDeep }}><Trash2 size={14} /></button>
                  </div>
                );
              })}
            </div>
            <button onClick={addDishItem} disabled={pantry.length === 0} style={{ color: COLORS.herb, borderColor: COLORS.herb, opacity: pantry.length === 0 ? 0.4 : 1 }} className="border rounded-lg px-3 py-1.5 text-xs font-medium flex items-center gap-1 mb-3">
              <Plus size={13} /> Adicionar ingrediente usado
            </button>

            <label style={{ color: COLORS.wood }} className="text-xs font-medium">Esse prato rende quantas porções?</label>
            <input type="number" value={editing.yield} onChange={(e) => setEditing({ ...editing, yield: e.target.value })} placeholder="Ex: 1" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-3 py-2 mt-1 mb-3 text-sm outline-none bg-white" />

            <label style={{ color: COLORS.wood }} className="text-xs font-medium">Outro gasto extra (embalagem, etc.)</label>
            <input type="number" value={editing.extra_cost} onChange={(e) => setEditing({ ...editing, extra_cost: e.target.value })} placeholder="0" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-3 py-2 mt-1 mb-3 text-sm outline-none bg-white" />

            {(() => {
              const calc = computeProduct(editing, pantry, rateioFixo);
              const good = calc.profitPerUnit >= 0;
              return (
                <div style={{ background: good ? "#DCEEDC" : "#F5D9D3" }} className="rounded-xl p-3">
                  <p style={{ color: COLORS.woodSoft }} className="text-[11px] mb-1">Cada prato custa pra você fazer: <strong>{currency(calc.costPerUnit)}</strong></p>
                  <p style={{ color: good ? "#2A5A2A" : COLORS.pepperDeep }} className="text-base font-bold">
                    {good ? "Você ganha " : "Você está perdendo "}{currency(Math.abs(calc.profitPerUnit))} {good ? "em cada prato" : "em cada prato — considere aumentar o preço"}
                  </p>
                </div>
              );
            })()}
          </div>

          <div className="flex gap-2">
            <button onClick={() => setEditing(null)} style={{ borderColor: COLORS.line, color: COLORS.woodSoft }} className="flex-1 border rounded-xl py-2.5 text-sm font-medium">Cancelar</button>
            <button onClick={saveProduct} style={{ background: COLORS.pepper, color: "#fff" }} className="flex-1 rounded-xl py-2.5 text-sm font-semibold">Salvar</button>
          </div>
        </div>
      )}

      {tab === "custos" && <CustosTab pantry={pantry} setPantry={setPantry} fixedCosts={fixedCosts} setFixedCosts={setFixedCosts} totalFixedMonthly={totalFixedMonthly} rateioFixo={rateioFixo} />}

      {tab === "resumo" && <ResumoTab products={products} setProducts={setProducts} pantry={pantry} rateioFixo={rateioFixo} />}

      {tab === "secoes" && <SectionsTab categories={categories} setCategories={setCategories} />}

      {tab === "config" && (
        <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl p-4">
          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Nome do negócio</label>
          <input value={settingsDraft.business_name} onChange={(e) => setSettingsDraft({ ...settingsDraft, business_name: e.target.value })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />
          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Frase de efeito</label>
          <input value={settingsDraft.tagline} onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />
          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">WhatsApp (só números com DDI+DDD)</label>
          <input value={settingsDraft.whatsapp_number} onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsapp_number: e.target.value.replace(/\D/g, "") })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />
          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">CEP de origem (calcular frete)</label>
          <input value={settingsDraft.origin_cep} onChange={(e) => setSettingsDraft({ ...settingsDraft, origin_cep: e.target.value })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />
          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Mensagem extra (junto com o pedido)</label>
          <textarea value={settingsDraft.extra_message} onChange={(e) => setSettingsDraft({ ...settingsDraft, extra_message: e.target.value })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none resize-none" rows={2} />
          <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">PIN do painel</label>
          <input value={settingsDraft.pin} onChange={(e) => setSettingsDraft({ ...settingsDraft, pin: e.target.value.replace(/\D/g, "") })} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-4 text-sm outline-none" />
          <button onClick={saveSettings} style={{ background: COLORS.pepper, color: "#fff" }} className="w-full rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-1.5">
            {savedFlash ? <><Check size={14} /> Salvo!</> : "Salvar configurações"}
          </button>
        </div>
      )}
    </div>
  );
}

function SectionsTab({ categories, setCategories }) {
  const [editing, setEditing] = useState(null);

  const startNew = () => setEditing({ id: uid(), label: "", isNew: true });
  const startEdit = (c) => setEditing({ ...c, isNew: false });

  const save = () => {
    if (!editing.label.trim()) return;
    const clean = { ...editing };
    delete clean.isNew;
    const exists = categories.some((c) => c.id === clean.id);
    setCategories(exists ? categories.map((c) => (c.id === clean.id ? clean : c)) : [...categories, clean]);
    setEditing(null);
  };
  const remove = (id) => setCategories(categories.filter((c) => c.id !== id));
  const move = (idx, dir) => {
    const next = [...categories];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setCategories(next);
  };

  if (editing) {
    return (
      <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl p-4">
        <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="font-bold mb-3">{editing.isNew ? "Nova seção" : "Editar seção"}</p>
        <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Nome da seção</label>
        <input value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} placeholder="Ex: Prato do Dia" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-4 text-sm outline-none" />
        <div className="flex gap-2">
          <button onClick={() => setEditing(null)} style={{ borderColor: COLORS.line, color: COLORS.woodSoft }} className="flex-1 border rounded-xl py-2.5 text-sm font-medium">Cancelar</button>
          <button onClick={save} style={{ background: COLORS.pepper, color: "#fff" }} className="flex-1 rounded-xl py-2.5 text-sm font-semibold">Salvar</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button onClick={startNew} style={{ background: COLORS.pepper, color: "#fff" }} className="w-full rounded-2xl py-3 font-semibold mb-4 flex items-center justify-center gap-2"><Plus size={16} /> Nova seção</button>
      <p style={{ color: COLORS.woodSoft }} className="text-xs mb-3">As seções aparecem no cardápio na ordem de cima pra baixo. Use as setas pra reordenar.</p>
      <div className="space-y-2">
        {categories.map((c, idx) => (
          <div key={c.id} style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-xl p-3 flex items-center gap-3">
            <p style={{ color: COLORS.wood, fontFamily: "Fraunces, serif" }} className="text-sm font-semibold flex-1">{c.label}</p>
            <button onClick={() => move(idx, -1)} disabled={idx === 0} style={{ color: COLORS.woodSoft, opacity: idx === 0 ? 0.3 : 1 }}>↑</button>
            <button onClick={() => move(idx, 1)} disabled={idx === categories.length - 1} style={{ color: COLORS.woodSoft, opacity: idx === categories.length - 1 ? 0.3 : 1 }}>↓</button>
            <button onClick={() => startEdit(c)} style={{ color: COLORS.woodSoft }}><Pencil size={16} /></button>
            <button onClick={() => remove(c.id)} style={{ color: COLORS.pepperDeep }}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function CustosTab({ pantry, setPantry, fixedCosts, setFixedCosts, totalFixedMonthly, rateioFixo }) {
  const [section, setSection] = useState("ingredientes");
  return (
    <div>
      <div className="flex gap-2 mb-4">
        <button onClick={() => setSection("ingredientes")} style={{ background: section === "ingredientes" ? COLORS.herb : "transparent", color: section === "ingredientes" ? "#fff" : COLORS.woodSoft, border: `1px solid ${COLORS.herb}` }} className="rounded-full px-3 py-1.5 text-xs font-medium flex-1">Ingredientes que compro</button>
        <button onClick={() => setSection("fixos")} style={{ background: section === "fixos" ? COLORS.herb : "transparent", color: section === "fixos" ? "#fff" : COLORS.woodSoft, border: `1px solid ${COLORS.herb}` }} className="rounded-full px-3 py-1.5 text-xs font-medium flex-1">Gás, água e luz</button>
      </div>
      {section === "ingredientes" && <PantryTab pantry={pantry} setPantry={setPantry} />}
      {section === "fixos" && <FixedCostsTab fixedCosts={fixedCosts} setFixedCosts={setFixedCosts} totalFixedMonthly={totalFixedMonthly} rateioFixo={rateioFixo} />}
    </div>
  );
}

function PantryTab({ pantry, setPantry }) {
  const [editing, setEditing] = useState(null);
  const startNew = () => setEditing({ id: uid(), name: "", unit: "g", package_qty: "", package_price: "", isNew: true });
  const startEdit = (ing) => setEditing({ ...ing, isNew: false });
  const save = () => {
    if (!editing.name || !editing.package_qty || !editing.package_price) return;
    const clean = { ...editing }; delete clean.isNew;
    const exists = pantry.some((p) => p.id === clean.id);
    setPantry(exists ? pantry.map((p) => (p.id === clean.id ? clean : p)) : [...pantry, clean]);
    setEditing(null);
  };
  const remove = (id) => setPantry(pantry.filter((p) => p.id !== id));

  if (editing) {
    return (
      <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl p-4">
        <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="font-bold mb-1">{editing.isNew ? "Novo ingrediente" : "Editar ingrediente"}</p>
        <p style={{ color: COLORS.woodSoft }} className="text-xs mb-3">Ex: você comprou um pacote de arroz de 5kg por R$25? Preencha assim.</p>
        <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Nome do ingrediente</label>
        <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Ex: Arroz" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />
        <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Como você mede?</label>
        <div className="flex gap-1.5 mb-3">
          {UNITS.map((u) => (
            <button key={u.id} onClick={() => setEditing({ ...editing, unit: u.id })} style={{ background: editing.unit === u.id ? COLORS.herb : COLORS.creamDeep, color: editing.unit === u.id ? "#fff" : COLORS.wood }} className="rounded-full px-3 py-1.5 text-xs font-medium">{u.label}</button>
          ))}
        </div>
        <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Quanto vinha no pacote (em {editing.unit === "un" ? "unidades" : editing.unit})</label>
        <input type="number" value={editing.package_qty} onChange={(e) => setEditing({ ...editing, package_qty: e.target.value })} placeholder={editing.unit === "un" ? "Ex: 12" : "Ex: 5000 (5kg)"} style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-3 text-sm outline-none" />
        <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Quanto você pagou (R$)</label>
        <input type="number" value={editing.package_price} onChange={(e) => setEditing({ ...editing, package_price: e.target.value })} placeholder="Ex: 25" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 mb-4 text-sm outline-none" />
        {editing.package_qty && editing.package_price && (
          <p style={{ color: "#2A5A2A", background: "#DCEEDC" }} className="text-xs rounded-lg px-3 py-2 mb-4">
            Cada {editing.unit === "un" ? "unidade" : editing.unit} custa: <strong>{currency(numOr0(editing.package_price) / numOr0(editing.package_qty))}</strong>
          </p>
        )}
        <div className="flex gap-2">
          <button onClick={() => setEditing(null)} style={{ borderColor: COLORS.line, color: COLORS.woodSoft }} className="flex-1 border rounded-xl py-2.5 text-sm font-medium">Cancelar</button>
          <button onClick={save} style={{ background: COLORS.herb, color: "#fff" }} className="flex-1 rounded-xl py-2.5 text-sm font-semibold">Salvar</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button onClick={startNew} style={{ background: COLORS.herb, color: "#fff" }} className="w-full rounded-2xl py-3 font-semibold mb-4 flex items-center justify-center gap-2"><Plus size={16} /> Novo ingrediente</button>
      {pantry.length === 0 && <p style={{ color: COLORS.woodSoft }} className="text-sm text-center py-8">Cadastre aqui o que você compra pra cozinhar (arroz, feijão, carne, temperos...).</p>}
      <div className="space-y-2">
        {pantry.map((ing) => (
          <div key={ing.id} style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-xl p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p style={{ color: COLORS.wood, fontFamily: "Fraunces, serif" }} className="text-sm font-semibold truncate">{ing.name}</p>
              <p style={{ color: COLORS.woodSoft }} className="text-xs">{currency(numOr0(ing.package_price))} / {ing.package_qty}{ing.unit === "un" ? " un" : ing.unit} · custa {currency(costPerBaseUnit(ing))}/{ing.unit === "un" ? "un" : ing.unit}</p>
            </div>
            <button onClick={() => startEdit(ing)} style={{ color: COLORS.woodSoft }}><Pencil size={16} /></button>
            <button onClick={() => remove(ing.id)} style={{ color: COLORS.pepperDeep }}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function FixedCostsTab({ fixedCosts, setFixedCosts, totalFixedMonthly, rateioFixo }) {
  const [draft, setDraft] = useState({
    gas: fixedCosts.gas || "", agua: fixedCosts.agua || "", luz: fixedCosts.luz || "",
    entrega: fixedCosts.entrega || "", outros: fixedCosts.outros || "", batches_per_month: fixedCosts.batches_per_month || "",
    gas_helper: fixedCosts.gas_helper || { botijaoPrice: "", batchesPerBotijao: "" },
    agua_helper: fixedCosts.agua_helper || { billValue: "", percentUse: "" },
    luz_helper: fixedCosts.luz_helper || { kwhPrice: "", appliances: [] },
  });
  const [openHelper, setOpenHelper] = useState(null);
  const [saved, setSaved] = useState(false);
  const save = () => { setFixedCosts(draft); setSaved(true); setTimeout(() => setSaved(false), 1500); };

  const gasSuggested = (() => {
    const price = numOr0(draft.gas_helper.botijaoPrice);
    const batches = numOr0(draft.gas_helper.batchesPerBotijao);
    const perBatch = batches > 0 ? price / batches : 0;
    return perBatch * numOr0(draft.batches_per_month);
  })();
  const aguaSuggested = (numOr0(draft.agua_helper.billValue) * numOr0(draft.agua_helper.percentUse)) / 100;
  const luzApplianceCost = (a) => (numOr0(a.watts) / 1000) * numOr0(a.hoursPerMonth) * numOr0(draft.luz_helper.kwhPrice);
  const luzSuggested = (draft.luz_helper.appliances || []).reduce((s, a) => s + luzApplianceCost(a), 0);
  const addAppliance = () => setDraft({ ...draft, luz_helper: { ...draft.luz_helper, appliances: [...(draft.luz_helper.appliances || []), { id: uid(), name: "", watts: "", hoursPerMonth: "" }] } });
  const updateAppliance = (id, patch) => setDraft({ ...draft, luz_helper: { ...draft.luz_helper, appliances: draft.luz_helper.appliances.map((a) => a.id === id ? { ...a, ...patch } : a) } });
  const removeAppliance = (id) => setDraft({ ...draft, luz_helper: { ...draft.luz_helper, appliances: draft.luz_helper.appliances.filter((a) => a.id !== id) } });

  const HelperToggle = ({ field }) => (
    <button onClick={() => setOpenHelper(openHelper === field ? null : field)} style={{ color: COLORS.herb }} className="text-[11px] font-medium underline mb-2">
      {openHelper === field ? "Fechar calculadora" : "Não sei o valor, me ajuda a calcular"}
    </button>
  );

  return (
    <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl p-4">
      <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="font-bold mb-1">Gastos do mês com gás, água, luz e entrega</p>
      <p style={{ color: COLORS.woodSoft }} className="text-xs mb-4">Isso é dividido entre todos os pratos que você faz no mês. Se não souber o valor, use a calculadora — o número final sempre pode ser mudado à mão.</p>

      <div className="mb-1"><label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Gás (R$ por mês)</label>
        <input type="number" value={draft.gas} onChange={(e) => setDraft({ ...draft, gas: e.target.value })} placeholder="0" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none mb-1.5" /></div>
      <HelperToggle field="gas" />
      {openHelper === "gas" && (
        <div style={{ background: COLORS.creamDeep }} className="rounded-xl p-3 mb-3 space-y-2">
          <div><label style={{ color: COLORS.woodSoft }} className="text-[11px]">Quanto custa o botijão de gás?</label>
            <input type="number" value={draft.gas_helper.botijaoPrice} onChange={(e) => setDraft({ ...draft, gas_helper: { ...draft.gas_helper, botijaoPrice: e.target.value } })} placeholder="Ex: 120" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-2 py-1.5 text-xs outline-none" /></div>
          <div><label style={{ color: COLORS.woodSoft }} className="text-[11px]">Um botijão dá pra fazer quantas fornadas?</label>
            <input type="number" value={draft.gas_helper.batchesPerBotijao} onChange={(e) => setDraft({ ...draft, gas_helper: { ...draft.gas_helper, batchesPerBotijao: e.target.value } })} placeholder="Ex: 40" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-2 py-1.5 text-xs outline-none" /></div>
          <div className="flex items-center justify-between">
            <p style={{ color: "#2A5A2A" }} className="text-xs font-semibold">Sugestão: {currency(gasSuggested)} por mês</p>
            <button onClick={() => setDraft({ ...draft, gas: gasSuggested.toFixed(2) })} style={{ background: COLORS.herb, color: "#fff" }} className="rounded-lg px-2.5 py-1 text-[11px] font-semibold">Usar esse valor</button>
          </div>
        </div>
      )}

      <div className="mb-1"><label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Água (R$ por mês)</label>
        <input type="number" value={draft.agua} onChange={(e) => setDraft({ ...draft, agua: e.target.value })} placeholder="0" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none mb-1.5" /></div>
      <HelperToggle field="agua" />
      {openHelper === "agua" && (
        <div style={{ background: COLORS.creamDeep }} className="rounded-xl p-3 mb-3 space-y-2">
          <div><label style={{ color: COLORS.woodSoft }} className="text-[11px]">Quanto vem a conta de água?</label>
            <input type="number" value={draft.agua_helper.billValue} onChange={(e) => setDraft({ ...draft, agua_helper: { ...draft.agua_helper, billValue: e.target.value } })} placeholder="Ex: 90" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-2 py-1.5 text-xs outline-none" /></div>
          <div><label style={{ color: COLORS.woodSoft }} className="text-[11px]">Quanto % disso é pra cozinhar (chute 10 a 15%)</label>
            <input type="number" value={draft.agua_helper.percentUse} onChange={(e) => setDraft({ ...draft, agua_helper: { ...draft.agua_helper, percentUse: e.target.value } })} placeholder="Ex: 15" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-2 py-1.5 text-xs outline-none" /></div>
          <div className="flex items-center justify-between">
            <p style={{ color: "#2A5A2A" }} className="text-xs font-semibold">Sugestão: {currency(aguaSuggested)} por mês</p>
            <button onClick={() => setDraft({ ...draft, agua: aguaSuggested.toFixed(2) })} style={{ background: COLORS.herb, color: "#fff" }} className="rounded-lg px-2.5 py-1 text-[11px] font-semibold">Usar esse valor</button>
          </div>
        </div>
      )}

      <div className="mb-1"><label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Luz (R$ por mês)</label>
        <input type="number" value={draft.luz} onChange={(e) => setDraft({ ...draft, luz: e.target.value })} placeholder="0" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none mb-1.5" /></div>
      <HelperToggle field="luz" />
      {openHelper === "luz" && (
        <div style={{ background: COLORS.creamDeep }} className="rounded-xl p-3 mb-3 space-y-2">
          <div><label style={{ color: COLORS.woodSoft }} className="text-[11px]">Valor do kWh (está na conta de luz)</label>
            <input type="number" value={draft.luz_helper.kwhPrice} onChange={(e) => setDraft({ ...draft, luz_helper: { ...draft.luz_helper, kwhPrice: e.target.value } })} placeholder="Ex: 0.80" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-lg px-2 py-1.5 text-xs outline-none" /></div>
          {(draft.luz_helper.appliances || []).map((a) => (
            <div key={a.id} style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-lg p-2 space-y-1.5">
              <div className="flex gap-1.5 items-center">
                <input value={a.name} onChange={(e) => updateAppliance(a.id, { name: e.target.value })} placeholder="Ex: Fogão, geladeira..." style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-lg px-2 py-1 text-xs outline-none" />
                <button onClick={() => removeAppliance(a.id)} style={{ color: COLORS.pepperDeep }}><Trash2 size={13} /></button>
              </div>
              <div className="flex gap-1.5">
                <input type="number" value={a.watts} onChange={(e) => updateAppliance(a.id, { watts: e.target.value })} placeholder="Watts" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-lg px-2 py-1 text-xs outline-none" />
                <input type="number" value={a.hoursPerMonth} onChange={(e) => updateAppliance(a.id, { hoursPerMonth: e.target.value })} placeholder="Horas/mês" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-lg px-2 py-1 text-xs outline-none" />
              </div>
              <p style={{ color: COLORS.woodSoft }} className="text-[10px]">{currency(luzApplianceCost(a))} por mês</p>
            </div>
          ))}
          <button onClick={addAppliance} style={{ color: COLORS.herb, borderColor: COLORS.herb }} className="border rounded-lg px-3 py-1.5 text-xs font-medium flex items-center gap-1"><Plus size={13} /> Adicionar aparelho</button>
          <div className="flex items-center justify-between pt-1">
            <p style={{ color: "#2A5A2A" }} className="text-xs font-semibold">Sugestão: {currency(luzSuggested)} por mês</p>
            <button onClick={() => setDraft({ ...draft, luz: luzSuggested.toFixed(2) })} style={{ background: COLORS.herb, color: "#fff" }} className="rounded-lg px-2.5 py-1 text-[11px] font-semibold">Usar esse valor</button>
          </div>
        </div>
      )}

      <div className="mb-3"><label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Entrega / gasolina (R$ por mês)</label>
        <input type="number" value={draft.entrega} onChange={(e) => setDraft({ ...draft, entrega: e.target.value })} placeholder="0" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none" /></div>
      <div className="mb-3"><label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Outros gastos (embalagens, etc.)</label>
        <input type="number" value={draft.outros} onChange={(e) => setDraft({ ...draft, outros: e.target.value })} placeholder="0" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none" /></div>
      <div className="mb-4"><label style={{ color: COLORS.woodSoft }} className="text-xs font-medium">Quantas fornadas/produções você faz por mês?</label>
        <input type="number" value={draft.batches_per_month} onChange={(e) => setDraft({ ...draft, batches_per_month: e.target.value })} placeholder="Ex: 20" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none" /></div>

      <div style={{ background: "#DCEEDC" }} className="rounded-xl p-3 mb-4">
        <p style={{ color: "#2A5A2A" }} className="text-sm">No total, gasta: <strong>{currency(totalFixedMonthly)}</strong> por mês</p>
        <p style={{ color: "#2A5A2A" }} className="text-sm">Isso dá: <strong>{currency(rateioFixo)}</strong> a mais em cada prato</p>
      </div>
      <button onClick={save} style={{ background: COLORS.herb, color: "#fff" }} className="w-full rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-1.5">
        {saved ? <><Check size={14} /> Salvo!</> : "Salvar"}
      </button>
    </div>
  );
}

function ResumoTab({ products, setProducts, pantry, rateioFixo }) {
  const changeSold = (id, delta) => setProducts(products.map((p) => p.id === id ? { ...p, sold: Math.max(0, numOr0(p.sold) + delta) } : p));

  const rows = products.map((p) => {
    const calc = computeProduct(p, pantry, rateioFixo);
    const sold = numOr0(p.sold);
    return { ...p, ...calc, sold, revenue: numOr0(p.price) * sold, cost: calc.costPerUnit * sold, profit: calc.profitPerUnit * sold };
  });
  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);
  const totalProfit = rows.reduce((s, r) => s + r.profit, 0);

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 mb-5">
        <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-xl p-3 text-center">
          <p style={{ color: COLORS.woodSoft }} className="text-[10px] mb-1">Quanto entrou</p>
          <p style={{ color: COLORS.wood }} className="text-sm font-bold">{currency(totalRevenue)}</p>
        </div>
        <div style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-xl p-3 text-center">
          <p style={{ color: COLORS.woodSoft }} className="text-[10px] mb-1">Quanto gastou</p>
          <p style={{ color: COLORS.pepperDeep }} className="text-sm font-bold">{currency(totalCost)}</p>
        </div>
        <div style={{ background: "#DCEEDC", borderColor: COLORS.line }} className="border rounded-xl p-3 text-center">
          <p style={{ color: "#2A5A2A" }} className="text-[10px] mb-1">Quanto sobrou</p>
          <p style={{ color: "#2A5A2A" }} className="text-sm font-bold">{currency(totalProfit)}</p>
        </div>
      </div>

      <p style={{ color: COLORS.woodSoft }} className="text-xs mb-2">Toda vez que vender um prato, toque no + aqui embaixo:</p>
      {products.length === 0 ? (
        <p style={{ color: COLORS.woodSoft }} className="text-sm text-center py-8">Cadastre pratos primeiro pra poder registrar vendas.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-xl p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p style={{ color: COLORS.wood, fontFamily: "Fraunces, serif" }} className="text-sm font-semibold truncate">{r.name}</p>
                <p style={{ color: COLORS.woodSoft }} className="text-[11px]">{r.sold} vendido(s) · você ganhou {currency(r.profit)} com esse prato</p>
              </div>
              <button onClick={() => changeSold(r.id, -1)} style={{ borderColor: COLORS.line, color: COLORS.woodSoft }} className="border rounded-lg w-8 h-8 flex items-center justify-center">−</button>
              <span style={{ color: COLORS.wood }} className="text-sm font-bold w-6 text-center">{r.sold}</span>
              <button onClick={() => changeSold(r.id, 1)} style={{ background: COLORS.pepper, color: "#fff" }} className="rounded-lg w-8 h-8 flex items-center justify-center font-bold">+</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
