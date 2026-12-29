'use client'
import {useEffect,useState} from 'react'
import {Cookie,Plus,Minus,ShoppingBag,CheckCircle2,ArrowRight,CalendarDays,Heart,PackageCheck,Search,X,ImageOff} from 'lucide-react'
type Product={id:string;name:string;price_per_can:number;image_url?:string|null}
const money=(n:number)=>'RM '+n.toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2})
export default function CustomerPage(){
 const [products,setProducts]=useState<Product[]>([])
 const [loading,setLoading]=useState(true)
 const [catalogError,setCatalogError]=useState('')
 const [search,setSearch]=useState('')
 const [selectedOnly,setSelectedOnly]=useState(false)
 const [brokenImages,setBrokenImages]=useState<Record<string,boolean>>({})
 const [quantities,setQuantities]=useState<Record<string,number>>({})
 const [name,setName]=useState('')
 const [phone,setPhone]=useState('')
 const [email,setEmail]=useState('')
 const [dueDate,setDueDate]=useState('')
 const [submitting,setSubmitting]=useState(false)
 const [error,setError]=useState('')
 const [receipt,setReceipt]=useState('')
 const [receiptTotal,setReceiptTotal]=useState(0)
 useEffect(()=>{let live=true;fetch('/api/guest-orders',{cache:'no-store'}).then(async r=>{const body=await r.json();if(!r.ok)throw new Error(body.error||'Catalog unavailable');if(live)setProducts(body.products||[])}).catch(e=>{if(live)setCatalogError(String(e.message||e))}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[])
 const selected=products.filter(p=>(quantities[p.id]||0)>0).map(p=>({recipeId:p.id,cans:quantities[p.id]}))
 const cans=selected.reduce((sum,item)=>sum+item.cans,0)
 const visibleProducts=products.filter(p=>(!selectedOnly||(quantities[p.id]||0)>0)&&p.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
 const totalPrice=selected.reduce((sum,item)=>sum+item.cans*Number(products.find(p=>p.id===item.recipeId)?.price_per_can??0),0)
 const today=new Date();const minDate=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`
 function changeQty(id:string,step:number){
  setQuantities(old=>{
   const current=old[id]||0
   const next=Math.max(0,Math.min(50,current+step))
   const currentTotal=Object.values(old).reduce((sum,n)=>sum+n,0)
   const chosen=Object.values(old).filter(n=>n>0).length
   if(next>current&&(currentTotal>=100||(current===0&&chosen>=10)))return old
   return {...old,[id]:next}
  })
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(submitting)return
  if(selected.length===0){setError('Choose at least one biscuit.');return}
  if(cans>100){setError('A single order can contain at most 100 cans.');return}
  setSubmitting(true);setError('')
  try{
   const response=await fetch('/api/guest-orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name.trim(),phone:phone.trim(),email:email.trim(),dueDate,items:selected})})
   const result=await response.json()
   if(!response.ok)throw new Error(result.error||'Unable to place order')
   setReceiptTotal(Number(result.totalPrice));setReceipt(result.orderId);setQuantities({})
  }catch(err){setError(err instanceof Error?err.message:'Unable to place order')}finally{setSubmitting(false)}
 }
 const inputClass='mt-2 block w-full rounded-xl border border-[#e5d8ca] bg-[#fffefa] px-4 py-3.5 text-base text-[#3b3028] outline-none transition focus:border-[#aa795e] focus:ring-2 focus:ring-[#e7d4c4]'
 return <main className="min-h-screen bg-[#f5f9fc] pb-28 text-[#293a47] lg:pb-16">
  <div className="sticky top-0 z-30 border-b border-[#dce8ee] bg-white/95 shadow-sm backdrop-blur-md">
   <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
    <div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-2xl bg-[#9e5d45] text-white"><Cookie className="size-6"/></span><div><p className="font-serif text-lg font-bold tracking-wide sm:text-xl">Tan Bakery</p><p className="text-[11px] text-[#9a7b65]">Handmade with care · 新春手工年饼</p></div></div>
    <a href="#biscuits" className="rounded-full border border-[#dfd7ce] bg-[#fff8f0] px-4 py-2 text-xs font-bold text-[#874e39] transition hover:bg-[#ffedda]">Shop cookies <ArrowRight className="ml-1 inline size-3"/></a>
   </header>
  </div>
  <div className="mx-auto max-w-6xl px-4 sm:px-6">
   <div className="relative my-5 overflow-hidden rounded-[1.8rem] border border-[#cde2e9] bg-gradient-to-br from-[#d8f0ff] via-[#eaf7fb] to-[#fff4e9] px-5 py-8 sm:my-7 sm:px-10 sm:py-11">
    <div className="pointer-events-none absolute -right-8 top-0 hidden h-full w-2/5 opacity-50 sm:block"><div className="absolute right-10 top-5 text-8xl">🌸</div><div className="absolute right-32 bottom-4 text-6xl">🧧</div></div>
    <div className="relative max-w-xl"><p className="text-xs font-bold tracking-[.2em] text-[#a15b45]">TAN BAKERY · 2027 CNY COLLECTION</p>
     <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-[#7c4033] sm:text-5xl">新春年饼 · Handmade Cookies</h1>
     <p className="mt-3 max-w-lg text-sm leading-7 text-[#546776] sm:text-base">Your favourites, freshly made with care. 浏览年饼图片，选择罐数，轻松预订。</p>
     <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-[#6c5142]"><span className="rounded-full bg-white/75 px-3 py-1.5">✓ Handmade 手工制作</span><span className="rounded-full bg-white/75 px-3 py-1.5">✓ Order by jar 按罐订购</span><span className="rounded-full bg-white/75 px-3 py-1.5">✓ Confirm before payment</span></div>
    </div>
   </div>
   {receipt?<div role="status" className="mx-auto max-w-xl rounded-3xl border border-[#e6d6c6] bg-white p-8 text-center shadow-sm">
    <CheckCircle2 className="mx-auto mb-4 size-14 text-[#57936d]"/><h2 className="font-serif text-2xl font-bold">Your order is received!</h2>
    <p className="mt-3 text-sm leading-6 text-[#78695f]">Your order request has been sent to the bakery. We will review it before confirmation.</p>
    <p className="mt-4 rounded-xl bg-[#f9f3ec] p-3 text-xs font-medium break-all">Reference: {receipt}</p>
    <p className="mt-4 text-2xl font-bold text-[#9a5e40]">{money(receiptTotal)}</p>
    <p className="mt-2 text-xs text-[#827166]">This is not a payment confirmation. Keep your reference for follow-up.</p>
    <button type="button" onClick={()=>setReceipt('')} className="mt-6 rounded-xl bg-[#87543d] px-6 py-3 font-semibold text-white">Place another order</button>
   </div>:
   <form onSubmit={submit} className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
    <div className="min-w-0 space-y-7">
     <section id="biscuits" className="rounded-3xl border border-[#eee5dc] bg-[#fffefa] p-4 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3"><div><div className="text-[11px] font-bold uppercase tracking-[.16em] text-[#a3765b]">Step 01 · Pick your favourites</div><h2 className="mt-2 font-serif text-2xl font-bold">Choose your biscuits</h2><p className="mt-2 text-sm text-[#847367]">Each quantity means one jar / can · 每份数量以一罐计算</p></div><ShoppingBag className="mt-1 size-6 text-[#b58a72]"/></div>
      {loading?<p className="py-12 text-center text-sm text-[#816c5d]">Loading our cookie collection…</p>:catalogError?<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{catalogError}</p>:products.length===0?<p className="py-12 text-center text-sm text-[#796c60]">No biscuits available for online orders yet.</p>:
      <div className="mt-6 grid gap-4 sm:grid-cols-2">{products.map(p=>{
       const qty=quantities[p.id]||0
       const active=qty>0
       return <article key={p.id} className={`overflow-hidden rounded-2xl border bg-white transition-shadow ${active?'border-[#cfab93] shadow-md shadow-[#e9d1bb]/25':'border-[#ece1d7] hover:shadow-sm'}`}>
        <div className="flex h-44 items-center justify-center overflow-hidden bg-[#f9f2e9] sm:h-48">
         {p.image_url?<img src={p.image_url} alt={p.name+' cookie jar'} loading="lazy" className="h-full w-full object-contain p-2" onError={e=>{e.currentTarget.style.display='none'}}/>:<div className="flex flex-col items-center gap-2 text-[#b7947b]"><Cookie className="size-14" strokeWidth={1.2}/><span className="text-xs">Handmade biscuits</span></div>}
        </div>
        <div className="p-4"><h3 className="min-h-12 font-semibold leading-6 text-[#4b3429]">{p.name}</h3>
         <div className="mt-2 text-sm font-bold text-[#985e3d]">{money(Number(p.price_per_can))} <span className="font-normal text-[#8b7d70]">/ jar</span></div>
         <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#f0e8e1] pt-3">
          <span className="text-xs text-[#8c7a6c]">{active?qty+' '+(qty===1?'jar':'jars')+' selected':'Select quantity'}</span>
          <div className="flex items-center gap-2">
           <button type="button" aria-label={`Remove one jar of ${p.name}`} disabled={!qty} onClick={()=>changeQty(p.id,-1)} className="flex size-9 items-center justify-center rounded-full border border-[#ddcbbb] text-[#8e5e42] disabled:opacity-30"><Minus className="size-4"/></button>
           <span aria-live="polite" className="w-6 text-center text-sm font-bold tabular-nums">{qty}</span>
           <button type="button" aria-label={`Add one jar of ${p.name}`} disabled={qty>=50||cans>=100||(qty===0&&selected.length>=10)} onClick={()=>changeQty(p.id,1)} className="flex size-9 items-center justify-center rounded-full bg-[#9b6548] text-white disabled:opacity-30"><Plus className="size-4"/></button>
          </div>
         </div></div>
       </article>
      })}</div>}
      <p className="mt-4 text-xs text-[#998579]">Maximum 10 biscuit types and 100 jars per order.</p>
     </section>
     <section className="rounded-3xl border border-[#eee5dc] bg-[#fffefa] p-5 shadow-sm sm:p-7">
      <div className="text-[11px] font-bold uppercase tracking-[.16em] text-[#a3765b]">Step 02 · Almost there</div>
      <h2 className="mt-2 font-serif text-2xl font-bold">Your contact & pickup</h2>
      <p className="mt-2 text-sm text-[#847367]">We only use these details to contact you about your order.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
       <label className="text-sm font-semibold">Full name / 姓名<input required maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} className={inputClass} placeholder="Your full name"/></label>
       <label className="text-sm font-semibold">WhatsApp / 电话<input required maxLength={24} autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} className={inputClass} placeholder="+60…"/></label>
       <label className="text-sm font-semibold">Email / 电邮<input required type="email" maxLength={180} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className={inputClass} placeholder="name@example.com"/></label>
       <label className="text-sm font-semibold">Requested pickup date / 取货日期<div className="relative"><CalendarDays className="pointer-events-none absolute right-3 top-5 size-5 text-[#ad917e]"/><input required type="date" min={minDate} value={dueDate} onChange={e=>setDueDate(e.target.value)} className={inputClass}/></div></label>
      </div>
     </section>
    </div>
    <aside className="min-w-0 lg:sticky lg:top-6">
     <section className="rounded-3xl border border-[#e6d8cb] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-2"><PackageCheck className="size-5 text-[#99684b]"/><h2 className="font-serif text-xl font-bold">Your order</h2></div>
      <p className="mt-1 text-xs text-[#8c7b6e]">Review your selection before submitting</p>
      <div className="my-5 space-y-3 border-y border-[#f0e7de] py-4">
       {selected.length===0?<p className="py-3 text-center text-sm text-[#968579]">Choose some biscuits to begin. 🍪</p>:selected.map(item=>{
        const product=products.find(p=>p.id===item.recipeId)!
        return <div key={item.recipeId} className="flex items-start justify-between gap-3 text-xs"><span className="min-w-0 flex-1 leading-5 text-[#6d594a]">{product.name}<span className="ml-1 font-bold">× {item.cans}</span></span><span className="shrink-0 font-semibold tabular-nums">{money(item.cans*Number(product.price_per_can))}</span></div>
       })}
      </div>
      <div className="flex items-center justify-between text-sm"><span className="text-[#857366]">Total jars</span><strong>{cans}</strong></div>
      <div className="mt-4 flex items-baseline justify-between gap-2"><span className="font-semibold">Order total</span><strong className="text-2xl font-bold tabular-nums text-[#985e3d]">{money(totalPrice)}</strong></div>
      <p className="mt-4 rounded-xl bg-[#f8f2eb] p-3 text-xs leading-5 text-[#7d6b5e]">Order is confirmed by the bakery after review. No online payment is collected.</p>
      {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={submitting||cans===0||loading||!!catalogError} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#975d43] px-4 py-3.5 font-semibold text-white shadow-sm transition hover:bg-[#7e4832] disabled:opacity-40">{submitting?'Submitting your order…':'Submit order'}{!submitting&&<ArrowRight className="size-4"/>}</button>
     </section>
    </aside>
   </form>}
   <footer className="mt-10 pb-4 text-center text-xs text-[#978478]">Tan Bakery · Handmade biscuits with love</footer>
  </div>
 </main>
}
