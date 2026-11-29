/** UI-only labels: original Supabase order IDs stay unchanged for joins and updates. */
export type OrderLabelSource = {id:string;createdAt?:string|null}
export function buildOrderLabels(orders:OrderLabelSource[]):Record<string,string>{
 const ordered=[...orders].sort((a,b)=>{
  // When the database supplies creation timestamps, number by creation order.
  // Otherwise fall back to a deterministic ID ordering across reloads.
  const at=a.createdAt?Date.parse(a.createdAt):NaN
  const bt=b.createdAt?Date.parse(b.createdAt):NaN
  if(Number.isFinite(at)&&Number.isFinite(bt)&&at!==bt)return at-bt
  return a.id.localeCompare(b.id)
 })
 return Object.fromEntries(ordered.map((order,i)=>[order.id,`Order ${String(i+1).padStart(2,'0')}`]))
}
export function displayOrderLabel(id:string,labels:Record<string,string>){
 return labels[id]??'Order'
}
