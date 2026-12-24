import {normalizeProduct} from './catalog.mjs';
import {completedSale,effectiveSales} from './sales.mjs';

// Cada local conserva a quantidade de partida mais as reposições. Recalcular
// o saldo evita duplo desconto e devolve as unidades de pedidos reabertos.
export function stockBalance(locais,sold){
 let shortage=sold;
 const available=locais.map(location=>{
  const used=Math.min(shortage,location.quantidade);
  shortage-=used;
  return {...location,quantidade:location.quantidade-used};
 });
 return {locais:available,stockSold:sold,stockShortage:shortage};
}

export function stockCatalog(products,sales){
 if(!products.some(product=>product.stockSince>0))return products;
 const names=new Map(),sold=new Map(),ambiguous=new Set(),legacy=new Map();
 for(const product of products){
  for(const value of [product.nome,...(product.aliases || [])]){
   const name=normalizeProduct(value);
   if(!name)continue;
   if(!names.has(name))names.set(name,new Set());
   names.get(name).add(product);
  }
 }
 // Quando as linhas canónicas substituem um resumo CSV, mantêm o momento
 // da conclusão do pedido. effectiveSales escolhe uma só representação.
 for(const row of sales){
  if(!row.shopifyOrderId || !row.stockVersion || !completedSale(row))continue;
  if(row.shopifyLineItemId && row.id==='sh_'+row.shopifyOrderId+'_'+row.shopifyLineItemId)continue;
  legacy.set(row.shopifyOrderId,Math.max(legacy.get(row.shopifyOrderId) || 0,row.stockVersion));
 }
 for(const row of effectiveSales(sales)){
  if(!completedSale(row))continue;
  const version=row.stockVersion || legacy.get(row.shopifyOrderId);
  if(!version)continue;
  const matches=names.get(normalizeProduct(row.produto));
  if(!matches)continue;
  for(const product of matches){
   if(!product.stockSince || version<=product.stockSince)continue;
   if(matches.size!==1 || !Number.isSafeInteger(row.quantidade) || row.quantidade<1){
    ambiguous.add(product);
    continue;
   }
   sold.set(product,(sold.get(product) || 0)+row.quantidade);
  }
 }
 return products.map(product=>product.stockSince>0?{
  ...product,...stockBalance(product.locais || [],sold.get(product) || 0),stockReview:ambiguous.has(product)
 }:product);
}

// As versões do negócio de origem não valem na conta que recebe a cópia.
// Ao restaurar, a contagem parte do saldo disponível no momento da exportação.
export function restoreStock(products,sales){
 const balances=stockCatalog(products,sales);
 return products.map((product,index)=>product.stockSince>0?
  {...product,locais:balances[index].locais,stockSince:0}:product);
}
