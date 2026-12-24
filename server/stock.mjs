import {completedSale} from '../web/sales.mjs';

// A versão é atribuída na transacção do negócio. A data de entrega pode mudar
// e os relógios dos telemóveis podem divergir, por isso não servem de referência.
export function captureStock(collection,record,previous,version){
 if(collection==='produtos' && record.stockSince!==undefined){
  // O cliente pede a activação. Só o servidor decide a partir de que versão.
  return {...record,stockSince:previous?.stockSince || version};
 }
 if(collection!=='vendas')return record;
 const next={...record};
 delete next.stockVersion;
 if(!completedSale(next))return next;
 if(previous && completedSale(previous)){
  // Editar uma nota ou importar novamente não altera o movimento original.
  if(previous.stockVersion)next.stockVersion=previous.stockVersion;
 }else if(previous || !next.shopifyOrderId){
  // Uma encomenda Shopify já concluída na primeira leitura é histórico.
  next.stockVersion=version;
 }
 return next;
}
