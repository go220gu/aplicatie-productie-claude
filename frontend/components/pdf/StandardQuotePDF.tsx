/* eslint-disable jsx-a11y/alt-text -- These are PDF renderer images, not HTML elements. */
import React from 'react';
import { Document, Page, View, Text, Image, Font, StyleSheet } from '@react-pdf/renderer';
import { money, quoteTotals, restoreQuotePdfSettings, type StandardQuote } from '@/lib/standardProducts';

Font.register({family:'StandardOpenSans',fonts:[{src:'/fonts/open-sans/OpenSans-Regular.ttf'},{src:'/fonts/open-sans/OpenSans-Bold.ttf',fontWeight:700}]});
const styles=StyleSheet.create({
  page:{fontFamily:'StandardOpenSans',fontSize:9,color:'#334155',paddingTop:100,paddingHorizontal:36,paddingBottom:48},
  header:{position:'absolute',top:28,left:36,right:36,height:54,borderBottomWidth:2,borderBottomColor:'#4f46e5',flexDirection:'row',justifyContent:'space-between'},
  logo:{width:98,height:36,objectFit:'contain',objectPosition:'left'},brand:{fontSize:13,fontWeight:700,color:'#0f172a',maxWidth:250},
  muted:{fontSize:8,color:'#64748b'},title:{fontSize:22,fontWeight:700,color:'#0f172a',marginBottom:6},
  footer:{position:'absolute',bottom:22,left:36,right:36,paddingTop:8,borderTopWidth:1,borderTopColor:'#e2e8f0',fontSize:7,color:'#64748b',flexDirection:'row',justifyContent:'space-between'},
  label:{fontSize:8,color:'#4f46e5',fontWeight:700,marginBottom:5},box:{backgroundColor:'#f8fafc',borderRadius:7,padding:14,marginBottom:18},
  row:{flexDirection:'row',paddingVertical:9,borderBottomWidth:1,borderBottomColor:'#e2e8f0'},head:{backgroundColor:'#0f172a',color:'#fff',fontWeight:700,paddingHorizontal:8},
  name:{width:'46%',paddingRight:8},qty:{width:'16%',textAlign:'right'},price:{width:'19%',textAlign:'right'},amount:{width:'19%',textAlign:'right'},
  total:{marginTop:16,marginLeft:'auto',width:220},totalRow:{flexDirection:'row',justifyContent:'space-between',paddingVertical:5},
  final:{backgroundColor:'#eef2ff',padding:10,borderRadius:5,color:'#312e81',fontWeight:700,fontSize:12},
  body:{fontSize:9,lineHeight:1.6,marginBottom:12},hero:{width:'100%',height:235,objectFit:'contain',backgroundColor:'#f8fafc',borderRadius:8,marginBottom:12},
  gallery:{flexDirection:'row',gap:10,marginBottom:14},thumb:{width:240,height:125,objectFit:'contain',backgroundColor:'#f8fafc',borderRadius:6},
});
export default function StandardQuotePDF({quote}:{quote:StandardQuote}) {
  const totals=quoteTotals(quote),settings=restoreQuotePdfSettings(quote.pdfSettings);
  const pageStyle=[styles.page,{paddingBottom:settings.footerText?80:48}];
  const label={...styles.label,color:settings.accentColor};
  const header=<View fixed style={[styles.header,{borderBottomColor:settings.accentColor}]}><View>{quote.logo&&settings.showLogo?<Image style={styles.logo} src={quote.logo}/>:<Text style={styles.brand}>{quote.issuer}</Text>}<Text style={styles.muted}>{quote.issuer}</Text></View><View><Text style={{fontSize:10,fontWeight:700,color:settings.accentColor}}>{settings.documentLabel}</Text><Text style={styles.muted}>{quote.reference}</Text><Text style={styles.muted}>{quote.date.split('-').reverse().join('.')}</Text></View></View>;
  const footer=<View fixed style={styles.footer}><Text style={{maxWidth:450}}>{settings.footerText||`${quote.reference} · ${quote.client}`}</Text>{settings.showPageNumbers&&<Text render={({pageNumber,totalPages})=>`${pageNumber} / ${totalPages}`}/>}</View>;
  const nameWidth=!settings.showPrices?(settings.showQuantity?'80%':'100%'):!settings.showQuantity?'62%':'46%';
  return <Document title={`Ofertă ${quote.reference} — ${quote.client}`} author={quote.issuer}>
    <Page size="A4" style={pageStyle}>{header}{footer}
      {settings.showIntroLabel&&settings.introLabel&&<Text style={label}>{settings.introLabel}</Text>}{settings.showClaim&&settings.claim&&<Text style={styles.title}>{settings.claim}</Text>}
      <View style={styles.box}><Text style={label}>PENTRU {quote.client.toLocaleUpperCase('ro-RO')}</Text>{settings.showContact&&quote.contact&&<Text style={styles.body}>{quote.contact}</Text>}{settings.showValidity&&<Text style={styles.muted}>Ofertă valabilă până la {quote.validUntil.split('-').reverse().join('.')} · Monedă {quote.currency}</Text>}</View>
      <View style={[styles.row,styles.head]}><Text style={[styles.name,{width:nameWidth}]}>Produs</Text>{settings.showQuantity&&<Text style={[styles.qty,{width:settings.showPrices?'16%':'20%'}]}>Cantitate</Text>}{settings.showPrices&&<><Text style={styles.price}>Preț / UM</Text><Text style={styles.amount}>Valoare netă</Text></>}</View>
      {quote.lines.map((line,index)=><View key={line.id} wrap={false} style={[styles.row,{paddingHorizontal:8}]}><View style={[styles.name,{width:nameWidth}]}><Text style={{fontWeight:700,color:'#0f172a'}}>{line.name}</Text>{settings.showProductCode&&line.code&&<Text style={styles.muted}>{line.code}</Text>}{settings.showPrices&&line.discount>0&&<Text style={styles.muted}>Reducere {line.discount}%</Text>}</View>{settings.showQuantity&&<Text style={[styles.qty,{width:settings.showPrices?'16%':'20%'}]}>{line.quantity} {line.unit}</Text>}{settings.showPrices&&<><Text style={styles.price}>{money(line.unitPrice,quote.currency)}</Text><Text style={styles.amount}>{money(totals.lines[index],quote.currency)}</Text></>}</View>)}
      {settings.showTotals&&<View wrap={false} style={styles.total}><View style={styles.totalRow}><Text>Subtotal fără TVA</Text><Text>{money(totals.net,quote.currency)}</Text></View>{settings.showVat&&<View style={styles.totalRow}><Text>TVA {quote.vat}%</Text><Text>{money(totals.vat,quote.currency)}</Text></View>}<View style={[styles.totalRow,styles.final]}><Text>Total ofertă</Text><Text>{money(totals.total,quote.currency)}</Text></View></View>}
      {settings.showConditions&&<View style={{marginTop:22}}>{settings.conditionsLabel&&<Text style={label}>{settings.conditionsLabel}</Text>}{settings.showDelivery&&quote.delivery&&<Text style={styles.body}>Livrare: {quote.delivery}</Text>}{settings.showPayment&&quote.payment&&<Text style={styles.body}>Plată: {quote.payment}</Text>}{settings.showCommercialDescription&&quote.notes&&<Text style={styles.body}>{quote.notes}</Text>}{settings.showExchangeRate&&<Text style={styles.muted}>Prețurile unitare și reducerile sunt exprimate fără TVA. Curs utilizat: 1 EUR = {quote.exchangeRate} RON.</Text>}</View>}
      {settings.showIssuerDetails&&quote.issuerDetails&&<View style={{marginTop:20}}><Text style={label}>EMITENT</Text><Text style={styles.body}>{quote.issuerDetails}</Text></View>}
    </Page>
    {settings.showProductPages&&quote.lines.map((line,index)=><Page key={line.id} size="A4" style={pageStyle}>{header}{footer}<Text style={label}>FIȘĂ PRODUS · {String(index+1).padStart(2,'0')}</Text><Text style={styles.title}>{line.name}</Text>{settings.showProductCode&&line.code&&<Text style={[styles.muted,{marginBottom:14}]}>Cod produs · {line.code}</Text>}
      {settings.showProductImages&&line.images[0]&&<Image style={[styles.hero,{height:settings.imageHeight,objectFit:settings.imageFit}]} src={line.images[0]}/>}
      {settings.showProductImages&&Array.from({length:Math.ceil((line.images.length-1)/2)},(_,row)=><View key={row} wrap={false} style={styles.gallery}>{line.images.slice(1+row*2,3+row*2).map((src,i)=><Image key={i} style={[styles.thumb,{objectFit:settings.imageFit}]} src={src}/>)}</View>)}
      {settings.showSpecifications&&<>{settings.specificationsLabel&&<Text style={label}>{settings.specificationsLabel}</Text>}<Text style={styles.body}>{line.description||'Produs realizat conform configurației prezentate.'}</Text></>}
      {(settings.showQuantity||settings.showProductPrices)&&<View wrap={false} style={styles.box}><Text style={{fontWeight:700,color:settings.accentColor}}>{settings.showQuantity?`${line.quantity} ${line.unit}`:''}{settings.showProductPrices?`${settings.showQuantity?' · ':''}${money(line.unitPrice,quote.currency)} / ${line.unit} fără TVA`:''}</Text>{settings.showProductPrices&&<Text style={[styles.muted,{marginTop:4}]}>Valoare netă după reducere: {money(totals.lines[index],quote.currency)}</Text>}</View>}
    </Page>)}
    {settings.extraImages.map(image=><Page key={image.id} size="A4" style={pageStyle}>{header}{footer}<Image style={{width:'100%',height:image.caption?420:500,objectFit:settings.imageFit}} src={image.src}/>{image.caption&&<Text style={[styles.body,{marginTop:16}]}>{image.caption}</Text>}</Page>)}
  </Document>;
}
