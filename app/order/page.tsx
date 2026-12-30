'use client'
import {useEffect,useState} from 'react'
import {Cookie,Plus,Minus,ShoppingBag,CheckCircle2,UserRound,Mail,Phone,CalendarDays,Send,ImageOff} from 'lucide-react'

type Product={id:string;name:string;price_per_can:number;image_url?:string|null}
const money=(n:number)=>'RM '+n.toFixed(2)
const fieldClass='mt-2 w-full rounded-xl border border-[#decbb9] bg-white px-4 py-3 text-base text-[#39281e] outline-none transition placeholder:text-[#a18b7d] focus:border-[#a46646] focus:ring-2 focus:ring-[#f0dfd0]'
const todayISO=()=>{
 const date=new Date()
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}

export default function CustomerPage(){
 const [products,setProducts]=useState<Product[]>([])
 const [loading,setLoading]=useState(true)
 const [catalogError,setCatalogError]=useState('')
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
 useEffect(()=>{
  let live=true
  fetch('/api/guest-orders',{cache:'no-store'})
   .then(async response=>{
    const body=await response.json()
    if(!response.ok)throw new Error(body.error||'Catalog unavailable')
    if(live)setProducts(body.products||[])
   })
   .catch(err=>{if(live)setCatalogError(String(err.message||err))})
   .finally(()=>{if(live)setLoading(false)})
  return()=>{live=false}
 },[])
 const selected=products.filter(p=>(quantities[p.id]||0)>0).map(p=>({recipeId:p.id,cans:quantities[p.id]}))
 const cans=selected.reduce((sum,item)=>sum+item.cans,0)
 const totalPrice=selected.reduce((sum,item)=>sum+item.cans*Number(products.find(p=>p.id===item.recipeId)?.price_per_can??0),0)
 const minDate=todayISO()
 const changeQty=(id:string,change:number)=>{
  setQuantities(previous=>{
   const current=previous[id]||0
   const currentTotal=Object.values(previous).reduce((sum,qty)=>sum+qty,0)
   const next=Math.max(0,Math.min(50,current+change))
   if(next>current&&(currentTotal>=100||(current===0&&Object.values(previous).filter(q=>q>0).length>=10)))return previous
   return {...previous,[id]:next}
  })
 }
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(submitting)return
  if(!selected.length){setError('Choose at least one biscuit.');return}
  if(selected.length>10){setError('Choose no more than 10 biscuit varieties.');return}
  if(cans>100){setError('A single order can contain at most 100 cans.');return}
  setSubmitting(true)
  setError('')
  try{
   const response=await fetch('/api/guest-orders',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:name.trim(),phone:phone.trim(),email:email.trim(),dueDate,items:selected})
   })
   const result=await response.json()
   if(!response.ok)throw new Error(result.error||'Unable to place order')
   setReceiptTotal(Number(result.totalPrice))
   setReceipt(result.orderId)
   setQuantities({})
   window.scrollTo({top:0,behavior:'smooth'})
  }catch(err){setError(err instanceof Error?err.message:'Unable to place order')}
  finally{setSubmitting(false)}
 }
 return <main className="min-h-screen bg-[#fbf7f1] pb-24 text-[#382820] lg:pb-12">
  <header className="border-b border-[#efdfce] bg-[#fffaf3]">
   <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-4 sm:px-8">
    <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#946648] text-white shadow-sm"><Cookie className="size-7" strokeWidth={1.8}/></div>
    <div><h1 className="font-serif text-2xl font-bold leading-tight sm:text-3xl">Tan Bakery</h1><p className="text-xs text-[#796558] sm:text-sm">Fresh biscuits, ordered by the can</p></div>
   </div>
  </header>
  <div className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-8 sm:pt-8">
   <div className="relative mb-6 overflow-hidden rounded-3xl border border-[#e9d8c4] bg-gradient-to-r from-[#fff0de] via-[#fff7ec] to-[#fdebd8] px-5 py-7 text-center shadow-sm sm:mb-8 sm:px-10 sm:py-9">
    <div aria-hidden="true" className="pointer-events-none absolute -left-2 top-0 text-5xl opacity-80 sm:left-10 sm:text-7xl">🌸</div>
    <div aria-hidden="true" className="pointer-events-none absolute right-4 top-3 text-5xl sm:right-12 sm:text-7xl">🏮</div>
    <div className="relative"><p className="font-serif text-4xl font-bold italic tracking-wide text-[#ae291e] sm:text-6xl">2027</p>
     <h2 className="mt-1 text-2xl font-bold tracking-[.1em] text-[#8f271d] sm:text-3xl">精选手工年饼</h2>
     <p className="mt-1 font-serif text-lg italic text-[#944b37] sm:text-2xl">Premium Festive Cookies</p>
     <p className="mx-auto mt-3 w-fit rounded-full bg-[#9d3024] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#fff4e8] sm:text-sm">Handmade Festive Cookies</p>
    </div>
   </div>
   {receipt?<section role="status" className="mx-auto max-w-2xl rounded-3xl border border-[#eadbc9] bg-white px-6 py-12 text-center shadow-sm">
    <CheckCircle2 className="mx-auto mb-4 size-14 text-green-700"/>
    <h2 className="font-serif text-3xl font-bold">Order received!</h2>
    <p className="mt-3 text-[#756254]">Your order request has been sent to the bakery for confirmation.</p>
    <p className="mt-5 break-all rounded-xl bg-[#fff8ed] p-3 text-sm font-semibold">Reference: {receipt}</p>
    <p className="mt-3 text-2xl font-extrabold text-[#995839]">{money(receiptTotal)}</p>
    <p className="mt-3 text-sm text-[#857366]">Please save your reference. This is not a payment confirmation.</p>
    <button type="button" onClick={()=>setReceipt('')} className="mt-7 rounded-xl bg-[#955c3e] px-7 py-3 font-bold text-white">Place another order</button>
   </section>:
   <form onSubmit={submit} className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]">
    <section aria-labelledby="catalog-heading" className="min-w-0">
     <div className="mb-5"><h2 id="catalog-heading" className="flex items-center gap-2 font-serif text-2xl font-bold sm:text-3xl"><Cookie className="size-6 text-[#9b6145]"/>Choose Your Biscuits</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#7d685c]">Each quantity represents cans, not individual biscuits. Scroll to explore all our varieties.</p>
     </div>
     {loading?<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({length:6},(_,index)=><div key={index} className="h-44 animate-pulse rounded-2xl bg-[#f1e8dd] sm:h-72"/>)}</div>:
     catalogError?<p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">{catalogError}</p>:
     products.length===0?<p className="rounded-2xl border border-[#eadbcc] bg-white px-5 py-8 text-center text-sm">No biscuits available for online orders yet.</p>:
     <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:gap-4">
      {products.map(product=>{
       const qty=quantities[product.id]||0
       const photo=!!product.image_url&&!brokenImages[product.id]
       return <article key={product.id} className={qty?'flex min-w-0 gap-4 rounded-2xl border-2 border-[#c49a77] bg-[#fffbf6] p-3 shadow-sm sm:flex-col sm:gap-2 sm:p-3':'flex min-w-0 gap-4 rounded-2xl border border-[#edd9c5] bg-[#fffbf6] p-3 shadow-sm sm:flex-col sm:gap-2 sm:p-3'}>
        <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f8eee2] min-[380px]:size-32 sm:h-44 sm:w-full">
         {photo?<img src={product.image_url!} alt={product.name} loading="lazy" className="size-full object-contain" onError={()=>setBrokenImages(old=>({...old,[product.id]:true}))}/>:
          <div className="flex flex-col items-center gap-2 px-2 text-center text-[#ac8e79]"><ImageOff className="size-7"/><span className="text-[10px] leading-snug">Photo coming soon</span></div>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
         <div><h3 className="text-sm font-bold leading-snug text-[#382820] sm:min-h-10 sm:text-base">{product.name}</h3>
          <p className="mt-1.5 text-sm font-extrabold text-[#9a4e33]">{money(Number(product.price_per_can))}<span className="ml-1 text-xs font-medium">/ can</span></p>
         </div>
         <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="inline-flex h-10 items-center rounded-xl border border-[#ead4bf] bg-white">
           <button type="button" aria-label={'Remove one can of '+product.name} disabled={!qty} onClick={()=>changeQty(product.id,-1)} className="flex size-10 items-center justify-center rounded-l-xl hover:bg-[#f8ebdd] disabled:opacity-25"><Minus className="size-4"/></button>
           <span aria-live="polite" className="w-7 text-center text-sm font-bold tabular-nums">{qty}</span>
           <button type="button" aria-label={'Add one can of '+product.name} disabled={qty>=50||cans>=100||(qty===0&&selected.length>=10)} onClick={()=>changeQty(product.id,1)} className="flex size-10 items-center justify-center rounded-r-xl hover:bg-[#f8ebdd] disabled:opacity-25"><Plus className="size-4"/></button>
          </div>
          <span className="text-xs text-[#816d5f]">cans</span>
         </div>
        </div>
       </article>
      })}
     </div>}
     <p className="mt-4 text-xs text-[#8a7565]">Maximum 10 biscuit types and 100 cans per order.</p>
    </section>
    <aside className="min-w-0 space-y-5 lg:sticky lg:top-5">
     <section className="overflow-hidden rounded-2xl border border-[#e8d7c4] bg-white shadow-sm">
      <h2 className="flex items-center gap-2 bg-[#965f42] px-5 py-4 text-lg font-bold text-white"><ShoppingBag className="size-5"/>Order Summary</h2>
      <div className="p-5">
       {selected.length===0?<p className="py-6 text-center text-sm text-[#907a6d]">No biscuits selected yet.</p>:
       <div className="space-y-3">{selected.map(item=>{
        const product=products.find(p=>p.id===item.recipeId)
        return <div key={item.recipeId} className="flex items-start justify-between gap-3 text-sm">
         <div className="min-w-0"><p className="font-semibold text-[#493426]">{product?.name}</p><p className="mt-0.5 text-xs text-[#917768]">{item.cans} {item.cans===1?'can':'cans'}</p></div>
         <span className="shrink-0 font-semibold tabular-nums">{money(item.cans*Number(product?.price_per_can??0))}</span>
        </div>
       })}</div>}
       <div className="mt-5 flex items-center justify-between border-t border-[#ebded1] pt-4"><span className="text-sm font-semibold">Total ({cans} {cans===1?'can':'cans'})</span><strong className="text-xl text-[#99482b]">{money(totalPrice)}</strong></div>
       <p className="mt-3 text-xs leading-5 text-[#8a7569]">Bakery confirmation is required. No online payment is collected.</p>
      </div>
     </section>
     <section className="rounded-2xl border border-[#e8d7c4] bg-[#fffdfa] p-5 shadow-sm" id="customer-details">
      <h2 className="flex items-center gap-2 text-xl font-bold"><UserRound className="size-5 text-[#986449]"/>Your Details</h2>
      <div className="mt-5 space-y-4">
       <label className="block text-sm font-semibold">Name <span className="text-red-700">*</span><span className="relative block"><UserRound className="pointer-events-none absolute left-3 top-5 size-5 text-[#aa8c79]"/><input required autoComplete="name" maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name" className={fieldClass+' pl-11'}/></span></label>
       <label className="block text-sm font-semibold">Email <span className="text-red-700">*</span><span className="relative block"><Mail className="pointer-events-none absolute left-3 top-5 size-5 text-[#aa8c79]"/><input required type="email" autoComplete="email" maxLength={180} value={email} onChange={e=>setEmail(e.target.value)} placeholder="Your email address" className={fieldClass+' pl-11'}/></span></label>
       <label className="block text-sm font-semibold">Phone Number <span className="text-red-700">*</span><span className="relative block"><Phone className="pointer-events-none absolute left-3 top-5 size-5 text-[#aa8c79]"/><input required type="tel" autoComplete="tel" maxLength={24} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="e.g. 012-345 6789" className={fieldClass+' pl-11'}/></span></label>
       <label className="block text-sm font-semibold">Due Date <span className="text-red-700">*</span><span className="relative block"><CalendarDays className="pointer-events-none absolute left-3 top-5 size-5 text-[#aa8c79]"/><input required type="date" min={minDate} value={dueDate} onChange={e=>setDueDate(e.target.value)} className={fieldClass+' pl-11'}/></span></label>
      </div>
      {error&&<p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={submitting||cans===0||loading||!!catalogError} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#985c3e] px-4 py-4 text-base font-bold text-white shadow-sm transition hover:bg-[#7d482e] disabled:cursor-not-allowed disabled:opacity-40"><Send className="size-5"/>{submitting?'Submitting...':'Submit Order'}</button>
     </section>
    </aside>
   </form>}
  </div>
  {!receipt&&<div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#ecd9c7] bg-[#fffbf7]/95 px-4 py-3 shadow-[0_-4px_18px_#6244281a] backdrop-blur lg:hidden">
   <div className="mx-auto flex max-w-xl items-center justify-between gap-3"><div><p className="text-xs text-[#836b5d]">{cans} {cans===1?'can':'cans'} selected</p><p className="text-lg font-extrabold text-[#99482b]">{money(totalPrice)}</p></div>
    <a href="#customer-details" className="rounded-xl bg-[#985c3e] px-4 py-3 text-sm font-bold text-white">Order details ↓</a>
   </div>
  </div>}
 </main>
}
