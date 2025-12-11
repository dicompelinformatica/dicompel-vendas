import React, { useState } from 'react';
import { GoogleGenAI } from "@google/genai";
import useLocalStorage from './hooks/useLocalStorage';
import { InventoryItem, Stage, Unit } from './types';
import InventoryForm from './components/InventoryForm';
import InventoryTable from './components/InventoryTable';
import ComparisonTable, { ComparisonItem } from './components/ComparisonTable';
import { CheckIcon, DownloadIcon, RefreshCwIcon } from './components/icons';

// Declaração para o linter do TypeScript sobre a variável global XLSX
declare const XLSX: any;

const App: React.FC = () => {
  const [stage, setStage] = useLocalStorage<Stage>('inventoryStage', 'SETUP');
  const [counter1, setCounter1] = useLocalStorage<string>('counter1', '');
  const [counter2, setCounter2] = useLocalStorage<string>('counter2', '');
  const [counter3, setCounter3] = useLocalStorage<string>('counter3', '');

  const [firstCountItems, setFirstCountItems] = useLocalStorage<InventoryItem[]>('firstCountItems', []);
  const [secondCountItems, setSecondCountItems] = useLocalStorage<InventoryItem[]>('secondCountItems', []);
  const [thirdCountItems, setThirdCountItems] = useLocalStorage<InventoryItem[]>('thirdCountItems', []);

  const [comparisonData, setComparisonData] = useLocalStorage<ComparisonItem[]>('comparisonData', []);
  const [finalReport, setFinalReport] = useLocalStorage<any[]>('finalReport', []);

  const [aiSummary, setAiSummary] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const getItemKey = (item: { productCode: string, lot: string }) => `${item.productCode}-${item.lot}`.toLowerCase();
  
  const handleAddItem = (count: 'first' | 'second' | 'third') => (itemData: Omit<InventoryItem, 'id' | 'countTimestamp'>) => {
    const newItem: InventoryItem = {
      ...itemData,
      id: `${Date.now()}-${Math.random()}`,
      countTimestamp: Date.now(),
    };

    if (count === 'first') {
        const existingItemIndex = firstCountItems.findIndex(
            (i) => i.productCode.toLowerCase() === newItem.productCode.toLowerCase() && i.lot.toLowerCase() === newItem.lot.toLowerCase()
        );

        if (existingItemIndex > -1) {
            if (window.confirm('Este item (mesmo código e lote) já existe. Deseja somar a quantidade?')) {
                const updatedItems = [...firstCountItems];
                updatedItems[existingItemIndex].quantity += newItem.quantity;
                setFirstCountItems(updatedItems);
            }
            // If user cancels, do nothing.
            return; 
        }
        setFirstCountItems(prev => [...prev, newItem]);

    } else if (count === 'second') {
      setSecondCountItems(prev => [...prev, newItem]);
    } else {
      // Third count logic: replace existing item for that key
      const key = getItemKey(newItem);
      const existingIndex = thirdCountItems.findIndex(i => getItemKey(i) === key);
      if (existingIndex > -1) {
          const updatedItems = [...thirdCountItems];
          updatedItems[existingIndex] = newItem;
          setThirdCountItems(updatedItems);
      } else {
          setThirdCountItems(prev => [...prev, newItem]);
      }
    }
  };

  const handleDeleteItem = (count: 'first' | 'second' | 'third') => (id: string) => {
    if (count === 'first') {
      setFirstCountItems(prev => prev.filter(item => item.id !== id));
    } else if (count === 'second') {
      setSecondCountItems(prev => prev.filter(item => item.id !== id));
    } else {
      setThirdCountItems(prev => prev.filter(item => item.id !== id));
    }
  };

  const handleCompare = () => {
    const allItemsMap = new Map<string, { item1?: InventoryItem; item2?: InventoryItem }>();

    firstCountItems.forEach(item => {
      const key = getItemKey(item);
      allItemsMap.set(key, { ...allItemsMap.get(key), item1: item });
    });

    secondCountItems.forEach(item => {
      const key = getItemKey(item);
      allItemsMap.set(key, { ...allItemsMap.get(key), item2: item });
    });

    const results: ComparisonItem[] = Array.from(allItemsMap.entries()).map(([key, { item1, item2 }]) => {
      const isDivergent = (item1?.quantity !== item2?.quantity) || (item1?.unit !== item2?.unit) || !item1 || !item2;
      const representativeItem = item1 || item2;
      return {
        key,
        productCode: representativeItem!.productCode,
        description: representativeItem!.description,
        lot: representativeItem!.lot,
        location: representativeItem!.location,
        subLocation: representativeItem!.subLocation,
        item1,
        item2,
        isDivergent,
      };
    });
    setComparisonData(results);
    setStage('COMPARISON');
  };

  const handleGenerateFinalReport = () => {
    const report: any[] = [];
    const allKeys = new Set([...firstCountItems.map(getItemKey), ...secondCountItems.map(getItemKey), ...thirdCountItems.map(getItemKey)]);
    
    allKeys.forEach(key => {
        const item1 = firstCountItems.find(i => getItemKey(i) === key);
        const item2 = secondCountItems.find(i => getItemKey(i) === key);
        const item3 = thirdCountItems.find(i => getItemKey(i) === key);

        const representativeItem = item1 || item2 || item3;
        let finalQuantity = 0;
        let finalUnit = representativeItem?.unit || Unit.UNI;

        if (item3) {
            finalQuantity = item3.quantity;
            finalUnit = item3.unit;
        } else if (item1 && item2 && item1.quantity === item2.quantity && item1.unit === item2.unit) {
            finalQuantity = item1.quantity;
            finalUnit = item1.unit;
        } else if (item1 && !item2) { // Item only in first count
            finalQuantity = item1.quantity;
            finalUnit = item1.unit;
        } else if (item2 && !item1) { // Item only in second count
            finalQuantity = item2.quantity;
            finalUnit = item2.unit;
        } else if (item1 && item2) { // Divergent item without 3rd count
             finalQuantity = item1.quantity; // Defaulting to first count for report
             finalUnit = item1.unit;
        }


        report.push({
            key,
            productCode: representativeItem!.productCode,
            description: representativeItem!.description,
            lot: representativeItem!.lot,
            location: representativeItem!.location,
            subLocation: representativeItem!.subLocation,
            qty1: item1 ? `${item1.quantity} ${item1.unit}`: 'N/A',
            qty2: item2 ? `${item2.quantity} ${item2.unit}`: 'N/A',
            qty3: item3 ? `${item3.quantity} ${item3.unit}`: 'N/A',
            finalQty: `${finalQuantity} ${finalUnit}`,
            status: (!item1 || !item2 || item1.quantity !== item2.quantity || item1.unit !== item2.unit) ? (item3 ? 'Resolvido' : 'Divergente') : 'OK'
        });
    });
    setFinalReport(report);
    setStage('FINAL_REPORT');
  }

  const resetInventory = () => {
    if(window.confirm('Tem certeza que deseja reiniciar todo o processo de inventário? Todos os dados serão perdidos.')) {
      setStage('SETUP');
      setCounter1('');
      setCounter2('');
      setCounter3('');
      setFirstCountItems([]);
      setSecondCountItems([]);
      setThirdCountItems([]);
      setComparisonData([]);
      setFinalReport([]);
      setAiSummary('');
    }
  };
  
  const divergentItems = comparisonData.filter(item => item.isDivergent);

  const generateAISummary = async () => {
    setIsGenerating(true);
    setAiSummary('');
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        const reportText = finalReport.map(item => 
            `Produto: ${item.description} (${item.productCode}), Lote: ${item.lot}, Local: ${item.location}, Qtd Final: ${item.finalQty}, Status: ${item.status}`
        ).join('\n');
        
        const prompt = `
            Você é um assistente de análise de inventário. Analise o seguinte relatório de inventário e forneça um resumo executivo conciso em português.
            O resumo deve destacar:
            1. O número total de itens únicos contados.
            2. O número de itens que tiveram divergência entre a primeira e a segunda contagem.
            3. O número de divergências que foram resolvidas com uma terceira contagem.
            4. Quaisquer observações ou padrões notáveis (por exemplo, se as divergências se concentram em um local ou tipo de produto específico).
            Seja claro, objetivo e use um tom profissional.
            
            Dados do Relatório:
            ${reportText}
        `;
        
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
        });

        setAiSummary(response.text);

    } catch (error) {
        console.error("Erro ao gerar resumo com IA:", error);
        setAiSummary("Ocorreu um erro ao tentar gerar o resumo. Verifique a configuração da API Key e tente novamente.");
    } finally {
        setIsGenerating(false);
    }
  };

  const exportToExcel = (data: any[], fileName: string, isFinalReport = false) => {
    if (typeof XLSX === 'undefined') {
        alert('A biblioteca de exportação não foi carregada. Tente recarregar a página.');
        return;
    }

    let worksheetData;

    if (isFinalReport) {
        worksheetData = data.map(row => ({
            'Cód. Produto': row.productCode,
            'Descrição': row.description,
            'Lote': row.lot,
            'Local': row.location,
            'Sub-Local': row.subLocation,
            '1ª Cont.': row.qty1,
            '2ª Cont.': row.qty2,
            '3ª Cont.': row.qty3,
            'Qtd. Final': row.finalQty,
            'Status': row.status,
        }));
    } else {
       worksheetData = data.map(item => ({
            'Código do Produto': item.productCode,
            'Descrição': item.description,
            'Lote': item.lot,
            'Local': item.location,
            'Sub-Local': item.subLocation,
            'Origem': item.origin,
            'Quantidade': item.quantity,
            'Unidade': item.unit,
            'Contado por': item.counterName,
            'Timestamp': new Date(item.countTimestamp).toLocaleString(),
        }));
    }

    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Dados');
    XLSX.writeFile(workbook, fileName);
  };


  const renderStage = () => {
    switch (stage) {
      case 'SETUP':
        return (
          <div className="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto">
            <h1 className="text-3xl font-bold mb-6 text-center text-slate-800">Configuração Inicial</h1>
            <p className="text-center text-slate-600 mb-6">Informe o nome da pessoa que fará a primeira contagem.</p>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Nome do Contador 1"
                value={counter1}
                onChange={(e) => setCounter1(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-md"
              />
            </div>
            <button
              onClick={() => {
                if (!counter1) {
                  alert('Por favor, preencha o nome do contador.');
                  return;
                }
                setStage('FIRST_COUNT')
              }}
              className="mt-6 w-full bg-blue-600 text-white py-3 rounded-md hover:bg-blue-700 font-semibold text-lg"
            >
              Iniciar 1ª Contagem
            </button>
          </div>
        );
      case 'FIRST_COUNT':
        return (
          <div>
            <h1 className="text-3xl font-bold mb-6 text-slate-800">1ª Contagem ({counter1})</h1>
            <InventoryForm onAddItem={handleAddItem('first')} counterName={counter1} stage={stage} />
            <InventoryTable items={firstCountItems} title="Itens da 1ª Contagem" onDeleteItem={handleDeleteItem('first')} />
            <div className="mt-8 flex justify-end gap-4">
              <button onClick={() => exportToExcel(firstCountItems, 'primeira_contagem.xlsx')} className="bg-gray-700 text-white py-2 px-4 rounded-md hover:bg-gray-800 flex items-center gap-2">
                  <DownloadIcon /> Exportar Excel
              </button>
              <button onClick={() => setStage('SETUP_COUNTER_2')} className="bg-green-600 text-white py-2 px-6 rounded-md hover:bg-green-700 font-semibold">
                Finalizar 1ª Contagem
              </button>
            </div>
          </div>
        );
      case 'SETUP_COUNTER_2':
        return (
          <div className="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto">
            <h1 className="text-3xl font-bold mb-6 text-center text-slate-800">Próxima Etapa</h1>
            <p className="text-center text-slate-600 mb-6">Informe o nome da pessoa que fará a segunda contagem.</p>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Nome do Contador 2"
                value={counter2}
                onChange={(e) => setCounter2(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-md"
              />
            </div>
            <button
              onClick={() => {
                if (!counter2) {
                  alert('Por favor, preencha o nome do contador.');
                  return;
                }
                setStage('SECOND_COUNT')
              }}
              className="mt-6 w-full bg-blue-600 text-white py-3 rounded-md hover:bg-blue-700 font-semibold text-lg"
            >
              Iniciar 2ª Contagem
            </button>
          </div>
        );
      case 'SECOND_COUNT':
        return (
          <div>
            <h1 className="text-3xl font-bold mb-6 text-slate-800">2ª Contagem ({counter2})</h1>
            <InventoryForm onAddItem={handleAddItem('second')} counterName={counter2} stage={stage} firstCountItems={firstCountItems} />
            <InventoryTable items={secondCountItems} title="Itens da 2ª Contagem" onDeleteItem={handleDeleteItem('second')} />
            <div className="mt-8 flex justify-end gap-4">
               <button onClick={() => exportToExcel(secondCountItems, 'segunda_contagem.xlsx')} className="bg-gray-700 text-white py-2 px-4 rounded-md hover:bg-gray-800 flex items-center gap-2">
                  <DownloadIcon /> Exportar Excel
              </button>
              <button onClick={handleCompare} className="bg-green-600 text-white py-2 px-6 rounded-md hover:bg-green-700 font-semibold">
                Finalizar e Comparar
              </button>
            </div>
          </div>
        );
      case 'COMPARISON':
        return (
          <div>
            <h1 className="text-3xl font-bold mb-6 text-slate-800">Comparação</h1>
            <ComparisonTable comparisonData={comparisonData} />
            <div className="mt-8 flex justify-end gap-4">
               {divergentItems.length > 0 ? (
                 <button onClick={() => setStage('SETUP_COUNTER_3')} className="bg-orange-500 text-white py-2 px-6 rounded-md hover:bg-orange-600 font-semibold">
                  Iniciar 3ª Contagem ({divergentItems.length} divergências)
                </button>
               ) : (
                <button onClick={handleGenerateFinalReport} className="bg-green-600 text-white py-2 px-6 rounded-md hover:bg-green-700 font-semibold flex items-center gap-2">
                    <CheckIcon /> Gerar Relatório Final
                </button>
               )}
            </div>
          </div>
        );
      case 'SETUP_COUNTER_3':
         return (
          <div className="bg-white p-8 rounded-lg shadow-md max-w-md mx-auto">
            <h1 className="text-3xl font-bold mb-6 text-center text-slate-800">Contagem de Desempate</h1>
             <p className="text-center text-slate-600 mb-6">Foram encontradas divergências. Informe o nome do terceiro contador para resolvê-las.</p>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Nome do Contador 3 (desempate)"
                value={counter3}
                onChange={(e) => setCounter3(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-md"
              />
            </div>
            <button
              onClick={() => {
                if (!counter3) {
                  alert('Por favor, preencha o nome do contador.');
                  return;
                }
                setStage('THIRD_COUNT')
              }}
              className="mt-6 w-full bg-orange-500 text-white py-3 rounded-md hover:bg-orange-600 font-semibold text-lg"
            >
              Iniciar 3ª Contagem
            </button>
          </div>
        );
      case 'THIRD_COUNT':
        return (
            <div>
                <h1 className="text-3xl font-bold mb-6 text-slate-800">3ª Contagem - Desempate ({counter3})</h1>
                <p className="mb-4 text-slate-600">Por favor, re-conte apenas os itens listados abaixo que apresentaram divergência.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div>
                        <h3 className="text-xl font-bold mb-4 text-slate-700">Itens Divergentes</h3>
                        <div className="bg-white p-4 rounded-lg shadow-md max-h-96 overflow-y-auto">
                            <ul>
                                {divergentItems.map(item => (
                                    <li key={item.key} className="p-3 border-b border-gray-200 last:border-b-0">
                                        <p className="font-semibold">{item.description} ({item.productCode})</p>
                                        <p className="text-sm text-gray-600">Lote: {item.lot}, Local: {item.location} ({item.subLocation})</p>
                                        <p className="text-sm text-red-600 font-medium">
                                            1ª: {item.item1 ? `${item.item1.quantity} ${item.item1.unit}` : 'N/A'} | 
                                            2ª: {item.item2 ? `${item.item2.quantity} ${item.item2.unit}` : 'N/A'}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                    <div>
                        <InventoryForm onAddItem={handleAddItem('third')} counterName={counter3} stage={stage} firstCountItems={firstCountItems}/>
                        <InventoryTable items={thirdCountItems} title="Itens da 3ª Contagem" onDeleteItem={handleDeleteItem('third')} />
                    </div>
                </div>
                 <div className="mt-8 flex justify-end">
                    <button onClick={handleGenerateFinalReport} className="bg-green-600 text-white py-2 px-6 rounded-md hover:bg-green-700 font-semibold">
                        Finalizar e Gerar Relatório Final
                    </button>
                </div>
            </div>
        );
        case 'FINAL_REPORT':
            return (
                <div>
                    <h1 className="text-3xl font-bold mb-6 text-slate-800">Relatório Final do Inventário</h1>
                    
                     <div className="bg-blue-50 border border-blue-200 p-6 rounded-lg shadow-md mb-8">
                        <h2 className="text-2xl font-bold mb-4 text-blue-800">Análise com IA (Gemini)</h2>
                        <p className="text-slate-600 mb-4">Obtenha um resumo executivo e insights sobre seu inventário com o poder da IA.</p>
                        <button
                            onClick={generateAISummary}
                            disabled={isGenerating}
                            className="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:bg-blue-300 flex items-center gap-2"
                        >
                            {isGenerating ? 'Gerando...' : 'Gerar Resumo Inteligente'}
                        </button>
                        {aiSummary && (
                            <div className="mt-4 p-4 bg-white rounded-md border border-gray-200">
                                <h3 className="font-bold text-lg mb-2 text-slate-700">Resumo Executivo</h3>
                                <div className="prose prose-sm max-w-none text-slate-600 whitespace-pre-wrap">
                                    {aiSummary}
                                </div>
                            </div>
                        )}
                    </div>
                    
                    <div className="bg-white p-6 rounded-lg shadow-md mb-8">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-2xl font-bold text-slate-700">Relatório Consolidado</h2>
                            <button onClick={() => exportToExcel(finalReport, 'relatorio_final_inventario.xlsx', true)} className="bg-gray-700 text-white py-2 px-4 rounded-md hover:bg-gray-800 flex items-center gap-2">
                                <DownloadIcon /> Exportar Excel
                            </button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Produto</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Lote</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Local</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">1ª Cont.</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">2ª Cont.</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">3ª Cont.</th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Qtd. Final</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {finalReport.map(item => (
                                        <tr key={item.key}>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{item.description} ({item.productCode})</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.lot}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.location} ({item.subLocation})</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right">{item.qty1}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right">{item.qty2}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right">{item.qty3}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-800 font-bold text-right">{item.finalQty}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-medium">
                                                {item.status === 'OK' && <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">OK</span>}
                                                {item.status === 'Divergente' && <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Divergente</span>}
                                                {item.status === 'Resolvido' && <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">Resolvido</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )
      default:
        return <div>Estágio desconhecido</div>;
    }
  };

  return (
    <div className="bg-gray-50 min-h-screen font-sans">
      <header className="bg-white shadow-md">
        <nav className="container mx-auto px-6 py-4 flex justify-between items-center">
          <div className="text-2xl font-bold text-slate-800">
            <span role="img" aria-label="clipboard">📋</span> Inventário Inteligente
          </div>
          <button onClick={resetInventory} className="text-sm text-gray-600 hover:text-red-600 flex items-center gap-1">
             <RefreshCwIcon /> Reiniciar
          </button>
        </nav>
      </header>
      <main className="container mx-auto px-6 py-8">
        {renderStage()}
      </main>
      <footer className="text-center py-4 text-sm text-gray-500">
        Desenvolvido para otimizar seu controle de estoque. © 2024
      </footer>
    </div>
  );
};

export default App;