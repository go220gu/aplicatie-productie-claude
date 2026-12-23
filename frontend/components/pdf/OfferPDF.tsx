"use client";
import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font, Image as PdfImage } from '@react-pdf/renderer';

// Înregistrare fonturi
Font.register({
  family: 'Open Sans',
  fonts: [
    { src: 'https://cdn.jsdelivr.net/npm/open-sans-all@0.1.3/fonts/open-sans-regular.ttf' },
    { src: 'https://cdn.jsdelivr.net/npm/open-sans-all@0.1.3/fonts/open-sans-600.ttf', fontWeight: 600 },
    { src: 'https://cdn.jsdelivr.net/npm/open-sans-all@0.1.3/fonts/open-sans-700.ttf', fontWeight: 700 },
  ],
});

const styles = StyleSheet.create({
  page: { padding: 25, fontFamily: 'Open Sans', fontSize: 9, color: '#334155', backgroundColor: '#ffffff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#0f172a', paddingBottom: 8 },
  logo: { width: 50, height: 50, objectFit: 'contain' },
  titleData: { flexDirection: 'column', alignItems: 'flex-end' },
  title: { fontSize: 18, fontWeight: 700, color: '#0f172a', textTransform: 'uppercase' },
  subtitle: { fontSize: 8, color: '#64748b', marginTop: 2 },
  
  // Cartonas compact
  card: { backgroundColor: '#f8fafc', borderRadius: 4, padding: 8, marginBottom: 10, borderWidth: 1, borderColor: '#cbd5e1' }, 
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingBottom: 4 },
  cardTitle: { fontSize: 12, fontWeight: 700, color: '#1e293b' },
  
  // Layout continut
  contentRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  descCol: { flex: 2 },
  imgCol: { flex: 1 },
  
  // Imagine mica
  imageContainer: { height: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 4, borderWidth: 1, borderColor: '#e2e8f0' },
  image: { height: '100%', objectFit: 'contain' },
  
  // Tabel Preturi
  priceTable: { marginTop: 6, width: '100%', borderWidth: 1, borderColor: '#e2e8f0' },
  priceHeader: { flexDirection: 'row', backgroundColor: '#f1f5f9', padding: 3, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  priceRow: { flexDirection: 'row', padding: 3, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  colDesc: { flex: 3, fontSize: 8 },
  colVal: { flex: 1, textAlign: 'right', fontWeight: 700, fontSize: 8 },
  
  // Livrare
  timelineBox: { marginTop: 6, padding: 4, backgroundColor: '#fff7ed', borderRadius: 4, borderWidth: 1, borderColor: '#ffedd5' },
  timelineRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  
  footer: { position: 'absolute', bottom: 20, left: 30, right: 30, flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 8, fontSize: 7, color: '#94a3b8' }
});

import type { EstimateClient, OfferCard, OfferConfig, DeliveryData } from '@/lib/estimateTypes';

export const OfferPDF = ({ data, clientInfo, offerConfig, cursValutar, dataOferta }: {
  data: OfferCard[];
  clientInfo?: EstimateClient | null;
  offerConfig: OfferConfig;
  cursValutar: number;
  dataOferta: string;
  deliveryData?: DeliveryData;
}) => {
  const dataAfis = dataOferta ? new Date(dataOferta).toLocaleDateString('ro-RO') : new Date().toLocaleDateString('ro-RO');
  return (
  <Document>
    <Page size="A4" style={styles.page}>
      {/* HEADER */}
      <View style={styles.header}>
        <View><PdfImage src="/icon-512x512.png" style={styles.logo} /></View>
        <View style={styles.titleData}>
            <Text style={styles.title}>Ofertă Comercială</Text>
            <Text style={styles.subtitle}>Data: {dataAfis}</Text>
            <Text style={styles.subtitle}>Beneficiar: {clientInfo?.nume || clientInfo?.client || 'Client'}</Text>
            {cursValutar != null && Number(cursValutar) > 0 && (
              <Text style={[styles.subtitle, { marginTop: 4, color: '#0f172a', fontWeight: 600 }]}>
                Curs valutar ({dataAfis}): 1 EUR = {Number(cursValutar).toFixed(4)} RON
              </Text>
            )}
        </View>
      </View>

      {data.map((item, idx) => {
        // Fallback daca nu are grila salvata: generam o linie standard
        const gridToRender = (item.price_grid && item.price_grid.length > 0) 
            ? item.price_grid 
            : [{ id: 'std', label: `Tiraj Standard (${item.tiraj_dorit} buc)`, qty: item.tiraj_dorit, finalPrice: item.saved_final_price || 0 }];

        return (
        <View key={idx} style={styles.card} break={idx > 0 && idx % 2 === 0}>
            <View style={styles.cardHeader}><Text style={styles.cardTitle}>{item.articol} - {item.versiune}</Text></View>
            
            <View style={styles.contentRow}>
                <View style={styles.descCol}>
                    <Text style={{fontSize: 8, color: '#64748b', fontWeight: 700, marginBottom: 2}}>SPECIFICAȚII:</Text>
                    <Text style={{fontSize: 8, lineHeight: 1.3}}>{item.descriere}</Text>
                </View>
                {item.img && <View style={styles.imgCol}><View style={styles.imageContainer}><PdfImage src={item.img} style={styles.image} /></View></View>}
            </View>

            {/* LIVRARE */}
            {item.detalii_livrare && (
                <View style={styles.timelineBox}>
                    <View style={styles.timelineRow}>
                        <Text style={{fontSize: 7, color: '#f97316', fontWeight: 700}}>LIVRARE:</Text>
                        {item.detalii_livrare.hasSample && <Text style={{fontSize: 7}}>Mostră: {item.detalii_livrare.sampleDays} zile</Text>}
                        <Text style={{fontSize: 7}}>Producție: {item.detalii_livrare.productionDays} zile</Text>
                        {item.detalii_livrare.isStaggered && <Text style={{fontSize: 7}}>Parțial: {item.detalii_livrare.firstDeliveryDays} zile</Text>}
                    </View>
                    {item.detalii_livrare.notes && <Text style={{ fontSize: 7, fontStyle: 'italic', color: '#666', marginTop: 2 }}>{item.detalii_livrare.notes}</Text>}
                </View>
            )}

            {/* TABEL PRETURI */}
            <View style={styles.priceTable}>
                <View style={styles.priceHeader}>
                    <Text style={styles.colDesc}>Descriere & Cantitate</Text>
                    <Text style={styles.colVal}>Total ({offerConfig?.currency || 'EUR'})</Text>
                </View>
                {gridToRender.map((row, rIdx) => (
                    <View key={rIdx} style={styles.priceRow}>
                        <Text style={styles.colDesc}>{row.label} {row.id !== 'one' && row.qty > 1 ? `(${row.qty} buc)` : ''}</Text>
                        <Text style={styles.colVal}>{Number(row.finalPrice).toFixed(2)}</Text>
                    </View>
                ))}
            </View>
            {offerConfig?.includeVAT && <Text style={{fontSize: 7, color: '#64748b', marginTop: 3, textAlign: 'right'}}>(Prețurile includ TVA 19%)</Text>}
        </View>
      )})}

      <View style={styles.footer} fixed>
        <Text>Generat automat de Planner App{cursValutar != null && Number(cursValutar) > 0 ? ` • Curs: 1 EUR = ${Number(cursValutar).toFixed(4)} RON` : ''}</Text>
        <Text render={({ pageNumber, totalPages }) => `Pagina ${pageNumber} din ${totalPages}`} />
      </View>
    </Page>
  </Document>
  );
};
