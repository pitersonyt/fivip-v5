// Gross unit economics: no nominal subtraction across currencies.
export function unitGrossProfit(cost:number, costCurrency:string, price:number, priceCurrency:string){
 if(costCurrency!==priceCurrency||!Number.isFinite(cost)||!Number.isFinite(price)||cost<0||price<=0)return null
 // Values stored at two decimal places. Work in cents to avoid floating point subtraction noise.
 const revenue=Math.round(price*100)
 if(revenue<=0)return null
 const cents=revenue-Math.round(cost*100)
 return {profit:cents/100,margin:100*cents/revenue}
}
