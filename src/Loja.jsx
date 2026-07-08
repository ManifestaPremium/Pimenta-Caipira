import { useState, useEffect, useCallback } from "react";
import { supabase } from "./lib/supabase.js";
import { ShoppingCart, Plus, Minus, Trash2, X, ImageOff, Truck, Loader2, User, MapPin, CreditCard, Clock, Check, UtensilsCrossed } from "lucide-react";

const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;0,9..144,900;1,9..144,500;1,9..144,600&family=Caveat:wght@600;700&family=Inter:wght@400;500;600;700&display=swap');`;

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

// Gingham/checkered pattern for the "tablecloth" signature element
const GINGHAM = `repeating-linear-gradient(45deg, ${COLORS.pepper}22 0, ${COLORS.pepper}22 6px, transparent 6px, transparent 12px), repeating-linear-gradient(-45deg, ${COLORS.pepper}22 0, ${COLORS.pepper}22 6px, transparent 6px, transparent 12px)`;

const DEFAULT_CATEGORIES = [
  { id: "prato-do-dia", label: "Prato do Dia" },
  { id: "mais-pedidos", label: "Mais Pedidos" },
  { id: "prato-executivo", label: "Prato Executivo" },
  { id: "bebidas", label: "Bebidas" },
  { id: "sobremesa", label: "Sobremesa" },
];

const SEED_PRODUCTS = [
  {
    id: "seed-tropeiro",
    name: "Feijão Tropeiro com Linguiça",
    category: "prato-do-dia",
    price: 28,
    description: "Feijão tropeiro caseiro com linguiça, torresmo e couve.",
    photo: "",
    available: true,
    removable: ["Cebola", "Bacon"],
    extras: [{ name: "Ovo frito", price: 3 }, { name: "Torresmo extra", price: 5 }],
  },
  {
    id: "seed-frango-caipira",
    name: "Frango Caipira com Quiabo",
    category: "mais-pedidos",
    price: 32,
    description: "Frango caipira cozido lentamente com quiabo e temperos da roça.",
    photo: "",
    available: true,
    removable: ["Quiabo", "Pimenta"],
    extras: [{ name: "Arroz extra", price: 4 }],
  },
  {
    id: "seed-carne-panela",
    name: "Carne de Panela com Mandioca",
    category: "prato-executivo",
    price: 30,
    description: "Carne bem macia cozida no tempero caseiro, acompanha mandioca.",
    photo: "",
    available: true,
    removable: ["Cebola", "Pimentão"],
    extras: [],
  },
  {
    id: "seed-arroz",
    name: "Arroz Soltinho",
    category: "prato-executivo",
    price: 8,
    description: "Porção de arroz branco soltinho.",
    photo: "",
    available: true,
    removable: [],
    extras: [],
  },
  {
    id: "seed-couve",
    name: "Couve Refogada",
    category: "prato-executivo",
    price: 6,
    description: "Couve fresquinha refogada no alho.",
    photo: "",
    available: true,
    removable: ["Alho"],
    extras: [],
  },
  {
    id: "seed-suco",
    name: "Suco de Maracujá Natural",
    category: "bebidas",
    price: 7,
    description: "Suco natural feito na hora.",
    photo: "",
    available: true,
    removable: ["Açúcar"],
    extras: [],
  },
  {
    id: "seed-doce-leite",
    name: "Doce de Leite com Queijo",
    category: "sobremesa",
    price: 9,
    description: "Doce de leite cremoso com queijo minas.",
    photo: "",
    available: true,
    removable: [],
    extras: [],
  },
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
function onlyDigits(s) { return (s || "").replace(/\D/g, ""); }
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
async function cepToAddress(cep) {
  const digits = onlyDigits(cep);
  if (digits.length !== 8) throw new Error("CEP inválido");
  const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
  const data = await res.json();
  if (data.erro) throw new Error("CEP não encontrado");
  return data;
}
async function addressToLatLng(addr) {
  const parts = [addr.logradouro, addr.bairro, addr.localidade, addr.uf, "Brazil"].filter(Boolean);
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(parts.join(", "))}`);
  const data = await res.json();
  if (!data || data.length === 0) {
    const fq = [addr.bairro, addr.localidade, addr.uf, "Brazil"].filter(Boolean).join(", ");
    const res2 = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(fq)}`);
    const data2 = await res2.json();
    if (!data2 || data2.length === 0) throw new Error("Não localizamos esse endereço");
    return { lat: parseFloat(data2[0].lat), lon: parseFloat(data2[0].lon) };
  }
  return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
}
function deliveryTierFromKm(km) {
  if (km <= 5) return { fee: 6, label: "até 5 km" };
  if (km <= 8) return { fee: 8, label: "5 a 8 km" };
  return null;
}

export default function App() {
  const [products, setProducts] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [cart, setCart] = useState({}); // key: cartLineId -> {productId, qty, removed:[], extras:[], notes}
  const [cartOpen, setCartOpen] = useState(false);
  const [customizing, setCustomizing] = useState(null); // product being customized
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      let p = [];
      let s = DEFAULT_SETTINGS;
      let c = {};
      let cats = DEFAULT_CATEGORIES;

      try {
        const { data } = await supabase.from("pimenta_products").select("*");
        p = data || [];
      } catch (e) {}

      try {
        const { data } = await supabase.from("pimenta_categories").select("*").order("id");
        if (data && data.length > 0) cats = data;
        else await supabase.from("pimenta_categories").upsert(DEFAULT_CATEGORIES);
      } catch (e) {}

      try {
        const { data } = await supabase.from("pimenta_settings").select("*").eq("id", 1).single();
        if (data) s = { ...DEFAULT_SETTINGS, ...data };
        else await supabase.from("pimenta_settings").upsert({ ...DEFAULT_SETTINGS, id: 1 });
      } catch (e) {}

      try {
        const stored = localStorage.getItem("pimenta_cart");
        if (stored) c = JSON.parse(stored);
      } catch (e) {}

      if (p.length === 0) {
        try {
          await supabase.from("pimenta_products").upsert(SEED_PRODUCTS);
          p = SEED_PRODUCTS;
        } catch (e) {}
      }

      setProducts(p); setSettings(s); setCart(c); setCategories(cats); setLoaded(true);
    })();
  }, []);

  const persistCart = useCallback((next) => {
    setCart(next);
    try { localStorage.setItem("pimenta_cart", JSON.stringify(next)); } catch (e) {}
  }, []);

  if (!loaded) {
    return (
      <div style={{ background: COLORS.cream, minHeight: "100vh" }} className="flex items-center justify-center">
        <style>{FONT_IMPORT}</style>
        <p style={{ fontFamily: "Inter, sans-serif", color: COLORS.woodSoft }}>Carregando...</p>
      </div>
    );
  }

  const cartCount = Object.values(cart).reduce((a, b) => a + b.qty, 0);

  const addToCart = (product, removed, extras, notes) => {
    const lineId = product.id + "::" + removed.sort().join(",") + "::" + extras.map((e) => e.name).sort().join(",") + "::" + (notes || "");
    const next = { ...cart };
    if (next[lineId]) next[lineId] = { ...next[lineId], qty: next[lineId].qty + 1 };
    else next[lineId] = { productId: product.id, qty: 1, removed, extras, notes: notes || "" };
    persistCart(next);
    setCustomizing(null);
  };

  return (
    <div style={{ background: COLORS.cream, minHeight: "100vh", fontFamily: "Inter, sans-serif" }}>
      <style>{FONT_IMPORT}</style>

      <div style={{ background: COLORS.wood }} className="relative">
        <div style={{ background: GINGHAM, height: 10 }} />
        <div className="px-4 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {settings.logo && <img src={settings.logo} alt="" style={{ width: 40, height: 40, objectFit: "contain", borderRadius: 10, background: COLORS.cream }} />}
            <div className="min-w-0">
              <p style={{ fontFamily: "Fraunces, serif", color: COLORS.cream, fontSize: "1.35rem", fontWeight: 800, fontStyle: "italic" }} className="truncate">{settings.business_name}</p>
              <p style={{ color: "#F0CDAE", fontSize: "0.78rem" }} className="truncate">{settings.tagline}</p>
              <p style={{ color: "#D9E8C9", fontFamily: "'Caveat', cursive", fontSize: "0.95rem", lineHeight: 1 }} className="truncate">feito com carinho, do jeito da roça</p>
            </div>
          </div>
          <button onClick={() => setCartOpen(true)} style={{ color: COLORS.cream }} className="relative p-2 shrink-0">
            <ShoppingCart size={24} />
            {cartCount > 0 && (
              <span style={{ background: COLORS.pepper, color: "#fff" }} className="absolute -top-1 -right-1 text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">{cartCount}</span>
            )}
          </button>
        </div>
        <div style={{ background: GINGHAM, height: 10 }} />
      </div>

      <Cardapio products={products} categories={categories} onOpenCustomize={setCustomizing} />

      {customizing && (
        <CustomizeModal product={customizing} onClose={() => setCustomizing(null)} onConfirm={(removed, extras, notes) => addToCart(customizing, removed, extras, notes)} />
      )}

      {cartOpen && (
        <CartDrawer cart={cart} products={products} settings={settings} setCart={persistCart} onClose={() => setCartOpen(false)} />
      )}
    </div>
  );
}

function Cardapio({ products, categories, onOpenCustomize }) {
  const available = products.filter((p) => p.available);
  if (available.length === 0) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <ImageOff size={28} style={{ color: COLORS.woodSoft }} className="mx-auto mb-3" />
        <p style={{ color: COLORS.woodSoft, fontFamily: "Fraunces, serif" }} className="text-lg">Nenhum prato disponível no momento. Volte em breve!</p>
      </div>
    );
  }
  return (
    <div className="max-w-3xl mx-auto px-4 py-5">
      <div style={{ background: COLORS.creamDeep, borderColor: COLORS.line }} className="border rounded-2xl px-4 py-2.5 mb-5 text-center">
        <p style={{ color: COLORS.woodSoft, fontSize: "0.8rem" }}>Pedido por encomenda — personalize seu prato e confirme pelo WhatsApp.</p>
      </div>
      {categories.map((cat) => {
        const items = available.filter((p) => p.category === cat.id);
        if (items.length === 0) return null;
        return (
          <div key={cat.id} className="mb-8">
            <div className="flex items-center gap-2 mb-3">
              <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood, fontStyle: "italic", letterSpacing: "0.01em" }} className="text-lg font-bold">{cat.label}</p>
              <div style={{ background: COLORS.line, height: 2 }} className="flex-1 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {items.map((p) => (
                <div key={p.id} style={{ background: COLORS.card, borderColor: COLORS.line }} className="border rounded-2xl overflow-hidden flex flex-col">
                  <div style={{ background: COLORS.creamDeep, aspectRatio: "1/1" }} className="w-full flex items-center justify-center overflow-hidden">
                    {p.photo ? <img src={p.photo} alt={p.name} className="w-full h-full object-cover" /> : <UtensilsCrossed size={26} style={{ color: COLORS.woodSoft }} />}
                  </div>
                  <div className="p-2.5 flex flex-col flex-1">
                    <p style={{ color: COLORS.wood, fontFamily: "Fraunces, serif" }} className="text-sm font-bold leading-tight mb-0.5">{p.name}</p>
                    {p.description && <p style={{ color: COLORS.woodSoft }} className="text-[11px] mb-1.5 leading-snug">{p.description}</p>}
                    <p style={{ color: COLORS.pepperDeep }} className="text-sm font-bold mb-2 mt-auto">{currency(p.price)}</p>
                    <button onClick={() => onOpenCustomize(p)} style={{ background: COLORS.pepper, color: "#fff" }} className="rounded-full py-1.5 text-xs font-bold flex items-center justify-center gap-1">
                      <Plus size={13} /> Adicionar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CustomizeModal({ product, onClose, onConfirm }) {
  const removableList = product.removable || [];
  const extrasList = product.extras || [];
  const [removed, setRemoved] = useState([]);
  const [extras, setExtras] = useState([]);
  const [notes, setNotes] = useState("");

  const toggleRemoved = (name) => setRemoved((r) => r.includes(name) ? r.filter((x) => x !== name) : [...r, name]);
  const toggleExtra = (extra) => setExtras((e) => e.some((x) => x.name === extra.name) ? e.filter((x) => x.name !== extra.name) : [...e, extra]);

  const extrasTotal = extras.reduce((s, e) => s + (Number(e.price) || 0), 0);
  const total = (Number(product.price) || 0) + extrasTotal;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div onClick={onClose} className="absolute inset-0 bg-black/40" />
      <div style={{ background: COLORS.cream }} className="relative w-full sm:max-w-md sm:rounded-3xl rounded-t-3xl max-h-[85vh] flex flex-col">
        <div style={{ borderColor: COLORS.line }} className="border-b px-4 py-3 flex items-center justify-between">
          <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="font-bold">{product.name}</p>
          <button onClick={onClose} style={{ color: COLORS.woodSoft }}><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-4 py-3 flex-1">
          {product.photo && (
            <div style={{ background: COLORS.creamDeep }} className="w-full aspect-video rounded-xl overflow-hidden mb-3">
              <img src={product.photo} className="w-full h-full object-cover" />
            </div>
          )}
          {product.description && <p style={{ color: COLORS.woodSoft }} className="text-xs mb-4">{product.description}</p>}

          {removableList.length > 0 && (
            <div className="mb-4">
              <p style={{ color: COLORS.wood }} className="text-sm font-semibold mb-2">Remover algum ingrediente?</p>
              <div className="space-y-1.5">
                {removableList.map((name) => (
                  <label key={name} className="flex items-center gap-2 text-sm" style={{ color: COLORS.wood }}>
                    <input type="checkbox" checked={!removed.includes(name)} onChange={() => toggleRemoved(name)} style={{ accentColor: COLORS.pepper }} className="w-4 h-4" />
                    {name}
                  </label>
                ))}
              </div>
            </div>
          )}

          {extrasList.length > 0 && (
            <div className="mb-2">
              <p style={{ color: COLORS.wood }} className="text-sm font-semibold mb-2">Quer adicionar algo?</p>
              <div className="space-y-1.5">
                {extrasList.map((extra) => (
                  <label key={extra.name} className="flex items-center justify-between text-sm" style={{ color: COLORS.wood }}>
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={extras.some((e) => e.name === extra.name)} onChange={() => toggleExtra(extra)} style={{ accentColor: COLORS.herb }} className="w-4 h-4" />
                      {extra.name}
                    </span>
                    <span style={{ color: COLORS.herb }} className="text-xs font-semibold">+{currency(extra.price)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="mb-2">
            <p style={{ color: COLORS.wood }} className="text-sm font-semibold mb-2">Alguma observação?</p>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: ponto da carne bem passado, embalar separado, etc."
              style={{ borderColor: COLORS.line, color: COLORS.wood, background: COLORS.card }}
              className="w-full border rounded-xl px-3 py-2 text-sm outline-none resize-none"
              rows={2}
            />
          </div>
        </div>
        <div style={{ borderColor: COLORS.line }} className="border-t px-4 py-3">
          <div className="flex justify-between mb-3">
            <span style={{ color: COLORS.woodSoft }} className="text-sm">Total</span>
            <span style={{ color: COLORS.wood }} className="font-bold">{currency(total)}</span>
          </div>
          <button onClick={() => onConfirm(removed, extras, notes)} style={{ background: COLORS.pepper, color: "#fff" }} className="w-full rounded-full py-3 font-bold flex items-center justify-center gap-2">
            <Plus size={16} /> Adicionar à sacola
          </button>
        </div>
      </div>
    </div>
  );
}

function CartDrawer({ cart, products, settings, setCart, onClose }) {
  const lines = Object.entries(cart).map(([lineId, v]) => ({
    lineId, qty: v.qty, removed: v.removed || [], extras: v.extras || [], notes: v.notes || "",
    product: products.find((p) => p.id === v.productId),
  })).filter((l) => l.product);

  const lineTotal = (l) => {
    const extrasSum = l.extras.reduce((s, e) => s + (Number(e.price) || 0), 0);
    return ((Number(l.product.price) || 0) + extrasSum) * l.qty;
  };
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0);

  const [cep, setCep] = useState("");
  const [delivery, setDelivery] = useState({ status: "idle" });
  const [customerName, setCustomerName] = useState("");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Pix");
  const [deliveryTime, setDeliveryTime] = useState("");

  const removeLine = (lineId) => { const n = { ...cart }; delete n[lineId]; setCart(n); };
  const changeQty = (lineId, delta) => {
    const n = { ...cart };
    const nq = (n[lineId]?.qty || 0) + delta;
    if (nq <= 0) delete n[lineId];
    else n[lineId] = { ...n[lineId], qty: nq };
    setCart(n);
  };

  const calcularFrete = async () => {
    if (onlyDigits(cep).length !== 8) { setDelivery({ status: "error", message: "Digite um CEP válido (8 números)." }); return; }
    setDelivery({ status: "loading" });
    try {
      const [originAddr, destAddr] = await Promise.all([cepToAddress(settings.origin_cep), cepToAddress(cep)]);
      const [originLL, destLL] = await Promise.all([addressToLatLng(originAddr), addressToLatLng(destAddr)]);
      const km = haversineKm(originLL.lat, originLL.lon, destLL.lat, destLL.lon);
      const tier = deliveryTierFromKm(km);
      if (!tier) setDelivery({ status: "toofar", km });
      else setDelivery({ status: "ok", km, fee: tier.fee, label: tier.label });
    } catch (e) {
      setDelivery({ status: "error", message: "Não conseguimos calcular automaticamente. Combine a entrega pelo WhatsApp." });
    }
  };

  const deliveryFee = delivery.status === "ok" ? delivery.fee : 0;
  const total = subtotal + deliveryFee;
  const canCheckout = lines.length > 0 && customerName.trim() && address.trim();

  const checkout = () => {
    if (lines.length === 0) return;
    let msg = `Olá! Meu nome é *${customerName}* e quero fazer um pedido no *${settings.business_name}*:\n\n`;
    lines.forEach((l) => {
      msg += `• ${l.qty}x ${l.product.name}`;
      if (l.removed.length) msg += ` (sem: ${l.removed.join(", ")})`;
      if (l.extras.length) msg += ` (com: ${l.extras.map((e) => e.name).join(", ")})`;
      if (l.notes) msg += ` [obs: ${l.notes}]`;
      msg += ` — ${currency(lineTotal(l))}\n`;
    });
    msg += `\nSubtotal: ${currency(subtotal)}\n`;
    if (delivery.status === "ok") {
      msg += `Entrega (CEP ${cep}, ~${delivery.km.toFixed(1)}km): ${currency(delivery.fee)}\n*Total: ${currency(total)}*\n`;
    } else if (delivery.status === "toofar") {
      msg += `CEP informado: ${cep} (fora do raio de entrega — vamos combinar a retirada)\n*Total (sem entrega): ${currency(subtotal)}*\n`;
    } else {
      msg += `*Total: ${currency(total)}*\n`;
    }
    msg += `\nEndereço: ${address}`;
    msg += `\nForma de pagamento: ${paymentMethod}`;
    msg += `\nHorário desejado: ${deliveryTime || "a combinar"}`;
    msg += `\n\nPor favor me confirme a disponibilidade. Obrigado(a)!`;
    if (settings.extra_message) msg += `\n\n${settings.extra_message}`;
    window.open(`https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div onClick={onClose} className="absolute inset-0 bg-black/40" />
      <div style={{ background: COLORS.cream }} className="relative w-full sm:max-w-md sm:rounded-3xl rounded-t-3xl max-h-[85vh] flex flex-col">
        <div style={{ borderColor: COLORS.line }} className="border-b px-4 py-3 flex items-center justify-between">
          <p style={{ fontFamily: "Fraunces, serif", color: COLORS.wood }} className="font-bold">Sua sacola</p>
          <button onClick={onClose} style={{ color: COLORS.woodSoft }}><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-4 py-3 flex-1">
          {lines.length === 0 ? (
            <p style={{ color: COLORS.woodSoft }} className="text-sm text-center py-8">Sua sacola está vazia.</p>
          ) : (
            <>
              {lines.map((l) => (
                <div key={l.lineId} className="flex items-start gap-2.5 py-2" style={{ borderBottom: `1px solid ${COLORS.line}` }}>
                  <div style={{ background: COLORS.creamDeep }} className="w-12 h-12 rounded-lg overflow-hidden shrink-0 flex items-center justify-center">
                    {l.product.photo ? <img src={l.product.photo} className="w-full h-full object-cover" /> : null}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p style={{ color: COLORS.wood }} className="text-sm font-semibold truncate">{l.product.name}</p>
                    {l.removed.length > 0 && <p style={{ color: COLORS.pepperDeep }} className="text-[10px]">sem: {l.removed.join(", ")}</p>}
                    {l.extras.length > 0 && <p style={{ color: COLORS.herb }} className="text-[10px]">com: {l.extras.map((e) => e.name).join(", ")}</p>}
                    {l.notes && <p style={{ color: COLORS.woodSoft }} className="text-[10px] italic">obs: {l.notes}</p>}
                    <p style={{ color: COLORS.pepperDeep }} className="text-xs font-semibold">{currency(lineTotal(l) / l.qty)}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button onClick={() => changeQty(l.lineId, -1)} style={{ color: COLORS.woodSoft }}><Minus size={14} /></button>
                    <span style={{ color: COLORS.wood }} className="text-sm w-4 text-center">{l.qty}</span>
                    <button onClick={() => changeQty(l.lineId, 1)} style={{ color: COLORS.woodSoft }}><Plus size={14} /></button>
                  </div>
                  <button onClick={() => removeLine(l.lineId)} style={{ color: COLORS.pepperDeep }} className="ml-1 shrink-0"><Trash2 size={15} /></button>
                </div>
              ))}

              <div className="mt-4 space-y-3">
                <div>
                  <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium flex items-center gap-1 mb-1.5"><User size={13} /> Seu nome</label>
                  <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nome completo" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none" />
                </div>
                <div>
                  <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium flex items-center gap-1 mb-1.5"><MapPin size={13} /> Endereço completo</label>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Rua, número, complemento, bairro" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none" />
                </div>
                <div>
                  <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium flex items-center gap-1 mb-1.5"><CreditCard size={13} /> Forma de pagamento</label>
                  <div className="flex gap-1.5">
                    {["Pix", "Dinheiro", "Cartão"].map((opt) => (
                      <button key={opt} onClick={() => setPaymentMethod(opt)} style={{ background: paymentMethod === opt ? COLORS.pepper : "transparent", color: paymentMethod === opt ? "#fff" : COLORS.woodSoft, border: `1px solid ${paymentMethod === opt ? COLORS.pepper : COLORS.line}` }} className="rounded-full px-3 py-1.5 text-xs font-medium flex-1">{opt}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium flex items-center gap-1 mb-1.5"><Clock size={13} /> Horário desejado</label>
                  <input value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)} placeholder="Ex: hoje no almoço" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="w-full border rounded-xl px-3 py-2 text-sm outline-none" />
                </div>
              </div>

              <div className="mt-4">
                <label style={{ color: COLORS.woodSoft }} className="text-xs font-medium flex items-center gap-1 mb-1.5"><Truck size={13} /> CEP para calcular a entrega</label>
                <div className="flex gap-2">
                  <input value={cep} onChange={(e) => setCep(e.target.value)} placeholder="00000-000" style={{ borderColor: COLORS.line, color: COLORS.wood }} className="flex-1 border rounded-xl px-3 py-2 text-sm outline-none" />
                  <button onClick={calcularFrete} disabled={delivery.status === "loading"} style={{ background: COLORS.pepper, color: "#fff" }} className="rounded-xl px-3 text-sm font-semibold flex items-center gap-1.5 shrink-0">
                    {delivery.status === "loading" ? <Loader2 size={14} className="animate-spin" /> : "Calcular"}
                  </button>
                </div>
                {delivery.status === "ok" && <p style={{ color: "#3A7A3A" }} className="text-xs mt-1.5">✓ {delivery.label} — taxa: {currency(delivery.fee)}</p>}
                {delivery.status === "toofar" && <p style={{ color: COLORS.pepperDeep }} className="text-xs mt-1.5">~{delivery.km.toFixed(1)}km, fora do raio. Combine a retirada pelo WhatsApp.</p>}
                {delivery.status === "error" && <p style={{ color: COLORS.pepperDeep }} className="text-xs mt-1.5">{delivery.message}</p>}
              </div>
            </>
          )}
        </div>
        <div style={{ borderColor: COLORS.line }} className="border-t px-4 py-3">
          <div className="flex justify-between text-sm mb-1"><span style={{ color: COLORS.woodSoft }}>Subtotal</span><span style={{ color: COLORS.wood }}>{currency(subtotal)}</span></div>
          {delivery.status === "ok" && <div className="flex justify-between text-sm mb-1"><span style={{ color: COLORS.woodSoft }}>Entrega</span><span style={{ color: COLORS.wood }}>{currency(delivery.fee)}</span></div>}
          <div className="flex justify-between mb-3"><span style={{ color: COLORS.woodSoft }} className="text-sm">Total</span><span style={{ color: COLORS.wood }} className="font-bold">{currency(delivery.status === "ok" ? total : subtotal)}</span></div>
          <button onClick={checkout} disabled={!canCheckout} style={{ background: canCheckout ? "#25D366" : COLORS.line, color: canCheckout ? "white" : COLORS.woodSoft }} className="w-full rounded-full py-3 font-bold flex items-center justify-center gap-2">
            Finalizar pedido no WhatsApp
          </button>
          {!canCheckout && lines.length > 0 && <p style={{ color: COLORS.woodSoft }} className="text-[11px] text-center mt-1.5">Preencha seu nome e endereço para finalizar.</p>}
        </div>
      </div>
    </div>
  );
}
