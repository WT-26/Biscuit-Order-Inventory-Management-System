/** Human-friendly permanent number only; never use for database joins. */
export type OrderLabelSource={
 id:string;status?:string;orderNumber?:number|null;createdAt?:string|null
}
export function buildOrderLabels(orders:OrderLabelSource[]):Record<string,string>{
 return Object.fromEntries(orders.map(order=>[
  order.id,
  order.orderNumber!=null&&Number.isSafeInteger(order.orderNumber)&&order.orderNumber>0
   ?`Order ${String(order.orderNumber).padStart(2,'0')}`
   :order.status==='Draft'?'Draft'
   :order.status==='Cancelled'?'Cancelled (unnumbered)'
   :'Order (unassigned)'
 ]))
}
export function displayOrderLabel(id:string,labels:Record<string,string>){
 return labels[id]??'Order (unassigned)'
}
