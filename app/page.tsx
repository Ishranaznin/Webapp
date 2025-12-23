"use client";

import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectItem, SelectTrigger, SelectContent,SelectValue } from "@/components/ui/select";



// -----------------------------
// Types
// -----------------------------
type LossPoint = { step: number; train: number; val: number; test: number };
type MIRecord = { layer: string; head: number; mi: number };
type PredPoint = { gt: number; pred: number };
type AttentionCell = { row: number; col: number; value: number };
type DashboardData = {
  loss: LossPoint[];
  predictions: PredPoint[];
  attention: { [layer: string]: { [head: string]: AttentionCell[] } };
  mutual_information: { [layer: string]: { [head: string]: number } };
};



// -----------------------------
// D3 Components
// -----------------------------
function LossCurveD3({ data }: { data: LossPoint[] }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!data || data.length === 0) return;
    if (data.some(d => isNaN(d.step))) return;
    const svg = d3.select(ref.current);
    svg.selectAll("*").remove();

    const width = 500;
    const height = 250;
    const margin = { top: 20, right: 20, bottom: 30, left: 40 };

    const x = d3
      .scaleLinear()
      .domain(d3.extent(data, (d) => d.step) as [number, number])
      .range([margin.left, width - margin.right]);

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => Math.max(d.train, d.val, d.test)) || 1])
      .nice()
      .range([height - margin.bottom, margin.top]);

    const line = (key: keyof LossPoint) =>
      d3.line<LossPoint>().x((d) => x(d.step)).y((d) => y(d[key]));

    svg
      .append("path")
      .datum(data)
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-width", 2)
      .attr("d", line("train"));

    svg
      .append("path")
      .datum(data)
      .attr("fill", "none")
      .attr("stroke", "orange")
      .attr("stroke-width", 2)
      .attr("d", line("val"));

    svg
      .append("path")
      .datum(data)
      .attr("fill", "none")
      .attr("stroke", "green")
      .attr("stroke-width", 2)
      .attr("d", line("test"));

    svg
      .append("g")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x));

    svg
      .append("g")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y));

    const tooltip = d3.select(tooltipRef.current);
    const bisect = d3.bisector<LossPoint, number>((d) => d.step).left;

    svg
      .append("rect")
      .attr("fill", "transparent")
      .attr("width", width)
      .attr("height", height)
      .on("mousemove", (event) => {
        const [mx] = d3.pointer(event);
        const step = Math.round(x.invert(mx));
        const i = bisect(data, step);
        const d = data[Math.min(i, data.length - 1)];
        tooltip
          .style("opacity", 1)
          .style("left", `${event.pageX + 12}px`)
          .style("top", `${event.pageY - 28}px`)
          .html(
            `<strong>Step:</strong> ${d.step}<br/>
             <strong>Train:</strong> ${d.train.toFixed(4)}<br/>
             <strong>Val:</strong> ${d.val.toFixed(4)}<br/>
             <strong>Test:</strong> ${d.test.toFixed(4)}`
          );
      })
      .on("mouseleave", () => tooltip.style("opacity", 0));
  }, [data]);


  return (<div style={{ position: "relative" }}><svg ref={ref} width={500} height={250} />
  <div ref={tooltipRef} style={{position:"absolute",background:"white",border:"1px solid #ccc",padding:"6px",borderRadius:"4px",fontSize:"12px",pointerEvents:"none",opacity:0}}/></div>);
}


/* -----------------------------
   //Prediction vs Ground Truth
----------------------------- */
function PredictionD3({ data }: { data: PredPoint[] }) {
  const ref = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!data || data.length === 0) return;
    
    const svg = d3.select(ref.current);
    svg.selectAll("*").remove();

    const w = 300,
      h = 300,
      pad = 40;
    const x = d3.scaleLinear().domain(d3.extent(data, d => d.gt) as [number, number]).nice().range([pad, w - pad]);
    const y = d3.scaleLinear().domain(d3.extent(data, d => d.pred) as [number, number]).nice().range([h - pad, pad]);

    svg
      .append("line")
      .attr("x1", x(x.domain()[0]))
      .attr("y1", y(x.domain()[0]))
      .attr("x2", x(x.domain()[1]))
      .attr("y2", y(x.domain()[1]))
      .attr("stroke", "#999")
      .attr("stroke-dasharray", "4");

    svg
      .selectAll("circle")
      .data(data)
      .enter()
      .append("circle")
      .attr("cx", d => x(d.gt))
      .attr("cy", d => y(d.pred))
      .attr("r", 4)
      .attr("fill", "purple")
      .attr("opacity", 0.7);

    svg.append("g").attr("transform", `translate(0,${h - pad})`).call(d3.axisBottom(x));
    svg.append("g").attr("transform", `translate(${pad},0)`).call(d3.axisLeft(y));
  }, [data]);

  return <svg ref={ref} width={300} height={300} />;
}

/* -----------------------------
   //Attention Heatmap
----------------------------- */
function AttentionD3({ data }: { data: AttentionCell[] }) {
  const ref = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!data || data.length === 0) return;
    
    const svg = d3.select(ref.current);
    svg.selectAll("*").remove();

    const size = 300;

    const maxRow = d3.max(data, d => d.row)! + 1;
    const maxCol = d3.max(data, d => d.col)! + 1;

    const cellW = size / maxCol;
    const cellH = size / maxRow;
    const color = d3.scaleSequential(d3.interpolateViridis).domain([0, 1]);

    svg
      .selectAll("rect")
      .data(data)
      .enter()
      .append("rect")
      .attr("x", (d) => d.col * cellW)
      .attr("y", (d) => d.row * cellH)
      .attr("width", cellW)
      .attr("height", cellH)
      .attr("fill", (d) => color(d.value));
  }, [data]);

  return <svg ref={ref} width={300} height={300} />;
}

// -----------------------------
//    Mutual Information
// ----------------------------- 

function MID3({ data }: { data: MIRecord[] }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!data || data.length === 0) return;
    
    const svg = d3.select(ref.current);
    svg.selectAll("*").remove();

    const width = 400;
    const height = 220;
    const margin = { top: 20, right: 20, bottom: 30, left: 50 };

    const x = d3
      .scaleBand()
      .domain(data.map(d => `H${d.head}`))
      .range([margin.left, width - margin.right])
      .padding(0.2);
    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, d => d.mi)!])
      .nice()
      .range([height - margin.bottom, margin.top]);

    const tooltip = d3.select(tooltipRef.current);

    svg
      .selectAll("rect")
      .data(data)
      .enter()
      .append("rect")
      .attr("x", d => x(`H${d.head}`)!)
      .attr("y", (d) => y(d.mi))
      .attr("width", x.bandwidth())
      .attr("height", (d) => y(0) - y(d.mi))
      .attr("fill", "teal")
      .on("mouseover", (event, d) =>
        tooltip
          .style("opacity", 1)
          .html(`<strong>${d.layer}-H${d.head}</strong><br/>MI: ${d.mi.toFixed(3)}`)
      )
      .on("mousemove", (event) =>
        tooltip.style("left", `${event.pageX + 12}px`).style("top", `${event.pageY - 28}px`)
      )
      .on("mouseleave", () => tooltip.style("opacity", 0));

    svg.append("g").attr("transform", `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x));
    svg.append("g").attr("transform", `translate(${margin.left},0)`).call(d3.axisLeft(y));
  }, [data]);


  return (<div style={{position:"relative"}}><svg ref={ref} width={400} height={220} /><div ref={tooltipRef} style={{position:"absolute",background:"white",border:"1px solid #ccc",padding:"6px",borderRadius:"4px",fontSize:"12px",pointerEvents:"none",opacity:0}}/></div>);
}


//-----------------------------
// Dashboard
//----------------------------- */

export default function D3Dashboard() {
  const [model, setModel] = useState("transformer");
  const [dataset, setDataset] = useState("synthetic_traffic");
  const [layer, setLayer] = useState("L0");
  const [head, setHead] = useState("H0");
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // -----------------------------
  // Example DATA (replace with your own)
  // -----------------------------
  const [lossData, setLossData] = useState<LossPoint[]>([]);
  const [predData, setPredData] = useState<PredPoint[]>([]);
  const [attentionData, setAttentionData] = useState<{[layer:string]: {[head:string]: AttentionCell[]}}>({});
  const [miData, setMIData] = useState<{[layer:string]: {[head:string]: number}}>({});

  

  useEffect(() => {
    if (!isReady || !model || !dataset) return;
    async function loadDashboardData() {
      try {
        setIsLoading(true);
        const res = await fetch(`/data/${dataset}_${model}.json`);

        if (!res.ok) throw new Error("Failed to load JSON");
        const data: DashboardData = await res.json();
        
        console.log('Loaded data:', data);
        setLossData(
        data.loss.map((d: any) => ({
          step: Number( d.epoch),
          train: Number(d.train),
          val: Number(d.val),
          test: Number(d.test),
          }))
        );
        
        setPredData(
          data.predictions.map((d: any) => ({
          gt: Number( d.gt),
          pred: Number(d.pred)
          })));
        setAttentionData(data.attention);
        setMIData(data.mutual_information);

      
        const firstLayer = Object.keys(data.attention)[0];
        const firstHead = Object.keys(data.attention[firstLayer])[0];
        setLayer(firstLayer);
        setHead(firstHead);
      } catch (err) {
        console.error(err);
      }finally {
      setIsLoading(false);
    }
    }

    loadDashboardData();
  }, [isReady,model, dataset]);
  // Prepare MI array for current layer
  const currentMI =
    layer && miData[layer]
      ? Object.keys(miData[layer]).map((h) => ({
          layer,
          head: Number(h.replace("H", "")),
          mi: miData[layer][h],
        }))
      : [];

  // Prepare Attention for current layer & head
  const currentAtt =
    layer && attentionData[layer] && attentionData[layer][head] ? attentionData[layer][head] : [];

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">

      <div className="lg:col-span-3 flex gap-4">
        <Select value={model} onValueChange={(v) => {
              setModel(v);
              setDataset("");
              setIsReady(false);
            }}>
          <SelectTrigger>
            <SelectValue placeholder="Select Model" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="transformer">Transformer</SelectItem>
            <SelectItem value="itransformer">iTransformer</SelectItem>
          </SelectContent>
        </Select>

        <Select value={dataset}  onValueChange={(v) => {
              setDataset(v);
              setIsReady(true);
            }}
            disabled={!model}
          >
        <SelectTrigger>
          <SelectValue placeholder="Select Dataset" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="traffic">Traffic</SelectItem>
          <SelectItem value="synthetic_traffic">Synthetic Traffic</SelectItem>
        </SelectContent>
      </Select>
      </div>

      <Card className="lg:col-span-2">
        <CardContent>
          <h2 className="font-semibold mb-2">Loss Curves</h2>
          <LossCurveD3 data={lossData}/>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <h2 className="font-semibold mb-2">Prediction vs Ground Truth</h2>
          <PredictionD3 data={predData}/>
        </CardContent>
      </Card>

      <Tabs defaultValue="mi" className="lg:col-span-3">
        <TabsList>
          <TabsTrigger value="mi">Mutual Information</TabsTrigger>
          <TabsTrigger value="att">Attention</TabsTrigger>
        </TabsList>

        <TabsContent value="mi">
          <Card className="mt-2">
            <CardContent>
              <Select value={layer} onValueChange={setLayer}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Layer" />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(attentionData).map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <MID3 data={currentMI} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="att">
          <Card className="mt-2">
            <CardContent>
              <Select value={layer} onValueChange={setLayer}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Layer" />
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(attentionData).map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={head} onValueChange={setHead}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Layer" />
                </SelectTrigger>
                <SelectContent>
                  {layer &&
                    attentionData[layer] &&
                    Object.keys(attentionData[layer]).map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>

              <AttentionD3 data={currentAtt} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}