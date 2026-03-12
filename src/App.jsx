import { useState, useRef } from "react";

const COLORS = {
  bg: "#0a0a0f",
  surface: "#12121a",
  border: "#1e1e2e",
  accent: "#00e5a0",
  accentDim: "#00e5a020",
  text: "#e8e8f0",
  muted: "#5a5a7a",
  warn: "#ff6b6b",
  mid: "#ffd166",
};

function CircleScore({ score }) {
  const radius = 70;
  const stroke = 8;
  const norm = radius - stroke / 2;
  const circ = 2 * Math.PI * norm;
  const offset = circ - (score / 100) * circ;
  const color = score >= 70 ? COLORS.accent : score >= 40 ? COLORS.mid : COLORS.warn;
  return (
    <div style={{ position: "relative", width: 160, height: 160, margin: "0 auto" }}>
      <svg width="160" height="160" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="80" cy="80" r={norm} fill="none" stroke={COLORS.border} strokeWidth={stroke} />
        <circle cx="80" cy="80" r={norm} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1)" }} />
      </svg>
      <div style={{ position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center" }}>
        <span style={{ fontSize:38,fontWeight:800,color,fontFamily:"'Courier New',monospace",letterSpacing:-2 }}>{score}%</span>
        <span style={{ fontSize:11,color:COLORS.muted,letterSpacing:2,textTransform:"uppercase",marginTop:2 }}>Match</span>
      </div>
    </div>
  );
}

function UploadBox({ label, value, onChange, icon }) {
  const ref = useRef();
  const [drag, setDrag] = useState(false);
  const handleFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => onChange(e.target.result);
    reader.readAsText(file);
  };
  return (
    <div style={{ flex: 1 }}>
      <div style={{ fontSize:11,letterSpacing:3,color:COLORS.muted,textTransform:"uppercase",marginBottom:10 }}>{icon} {label}</div>
      <div onDragOver={(e)=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)}
        onDrop={(e)=>{e.preventDefault();setDrag(false);handleFile(e.dataTransfer.files[0]);}}
        onClick={()=>ref.current.click()}
        style={{ border:`1.5px dashed ${drag?COLORS.accent:value?COLORS.accent+"60":COLORS.border}`,borderRadius:12,padding:"14px 16px",cursor:"pointer",background:drag?COLORS.accentDim:value?"#00e5a008":"transparent",transition:"all 0.2s",marginBottom:10,display:"flex",alignItems:"center",gap:8,fontSize:12,color:value?COLORS.accent:COLORS.muted }}>
        <span style={{ fontSize:16 }}>{value?"✓":"↑"}</span>
        {value?"File loaded — click to replace":"Drop .txt file or click to upload"}
      </div>
      <input ref={ref} type="file" accept=".txt,.md" style={{ display:"none" }} onChange={(e)=>handleFile(e.target.files[0])} />
      <textarea placeholder={`Or paste ${label.toLowerCase()} here...`} value={value} onChange={(e)=>onChange(e.target.value)}
        style={{ width:"100%",boxSizing:"border-box",resize:"vertical",minHeight:130,background:COLORS.surface,border:`1.5px solid ${COLORS.border}`,borderRadius:10,color:COLORS.text,fontSize:13,padding:"12px 14px",fontFamily:"inherit",lineHeight:1.6,outline:"none" }}
        onFocus={(e)=>e.target.style.borderColor=COLORS.accent+"80"}
        onBlur={(e)=>e.target.style.borderColor=COLORS.border} />
    </div>
  );
}

function Tag({ text, type }) {
  const colors = { match:{bg:"#00e5a015",border:"#00e5a040",text:COLORS.accent}, missing:{bg:"#ff6b6b15",border:"#ff6b6b40",text:COLORS.warn}, partial:{bg:"#ffd16615",border:"#ffd16640",text:COLORS.mid} };
  const c = colors[type]||colors.match;
  return <span style={{ display:"inline-block",background:c.bg,border:`1px solid ${c.border}`,color:c.text,borderRadius:6,padding:"3px 10px",fontSize:12,margin:"3px 4px 3px 0",fontWeight:500 }}>{text}</span>;
}

function Section({ title, items, type, emoji }) {
  if (!items?.length) return null;
  return (
    <div style={{ marginBottom:20 }}>
      <div style={{ fontSize:11,letterSpacing:2,color:COLORS.muted,textTransform:"uppercase",marginBottom:8 }}>{emoji} {title}</div>
      <div>{items.map((t,i)=><Tag key={i} text={t} type={type} />)}</div>
    </div>
  );
}

const OLLAMA_URL = "http://localhost:11434/api/chat";

export default function App() {
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [model, setModel] = useState("llama3.2");
  const [streamText, setStreamText] = useState("");

  const analyze = async () => {
    if (!resume.trim() || !jd.trim()) { setError("Please provide both your resume and the job description."); return; }
    setError(""); setLoading(true); setResult(null); setStreamText("");

    const systemPrompt = `You are a professional recruiter. Analyze a resume against a job description and return ONLY valid JSON, no markdown, no backticks, no explanation. Use exactly:
{"score":<0-100>,"verdict":"<one sentence>","matchedSkills":["..."],"missingSkills":["..."],"partialMatches":["..."],"experienceMatch":"<strong|moderate|weak>","educationMatch":"<strong|moderate|weak|not required>","highlights":["..."],"gaps":["..."],"tip":"<one tip>"}`;

    try {
      const res = await fetch(OLLAMA_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: true,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `RESUME:\n${resume}\n\n---\nJOB DESCRIPTION:\n${jd}` }
          ]
        })
      });

      if (!res.ok) throw new Error(`Ollama error ${res.status}. Is it running?`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = decoder.decode(value).split("\n").filter(Boolean);
        for (const line of lines) {
          try {
            const json = JSON.parse(line);
            if (json.message?.content) { fullText += json.message.content; setStreamText(fullText); }
          } catch {}
        }
      }

      const jsonMatch = fullText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("Model didn't return valid JSON. Try again or use a different model.");
      setResult(JSON.parse(jsonMatch[0]));
      setStreamText("");
    } catch (e) {
      setError(e.message.includes("fetch")||e.message.includes("Failed")
        ? "❌ Cannot connect to Ollama. Run: ollama serve  —  then try again."
        : `Error: ${e.message}`);
    } finally { setLoading(false); }
  };

  const matchColor = result ? (result.score>=70?COLORS.accent:result.score>=40?COLORS.mid:COLORS.warn) : COLORS.muted;

  return (
    <div style={{ minHeight:"100vh",background:COLORS.bg,color:COLORS.text,fontFamily:"'DM Sans','Segoe UI',sans-serif",padding:"40px 24px" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&display=swap" rel="stylesheet" />
      <div style={{ maxWidth:860,margin:"0 auto" }}>

        <div style={{ marginBottom:40,textAlign:"center" }}>
          <div style={{ fontSize:11,letterSpacing:5,color:COLORS.accent,textTransform:"uppercase",marginBottom:12 }}>◈ 100% Local · Powered by Ollama</div>
          <h1 style={{ margin:0,fontSize:"clamp(28px,5vw,46px)",fontWeight:800,letterSpacing:-1.5,lineHeight:1.1 }}>
            Resume <span style={{ color:COLORS.accent }}>Match</span> Analyzer
          </h1>
          <p style={{ color:COLORS.muted,marginTop:14,fontSize:15,maxWidth:480,margin:"14px auto 0" }}>
            Runs entirely on your machine. No API keys. No cloud. Just your local AI.
          </p>
        </div>

        <div style={{ background:COLORS.surface,border:`1px solid ${COLORS.border}`,borderRadius:12,padding:"14px 20px",marginBottom:16,display:"flex",alignItems:"center",gap:16,flexWrap:"wrap" }}>
          <span style={{ fontSize:11,letterSpacing:2,color:COLORS.muted,textTransform:"uppercase" }}>🤖 Ollama Model</span>
          <input value={model} onChange={(e)=>setModel(e.target.value)}
            style={{ background:COLORS.bg,border:`1px solid ${COLORS.border}`,borderRadius:8,color:COLORS.accent,fontSize:13,padding:"6px 12px",fontFamily:"'Courier New',monospace",outline:"none",width:200 }} />
          <span style={{ fontSize:12,color:COLORS.muted }}>e.g. llama3.2 · mistral · gemma3 · phi4 · deepseek-r1</span>
        </div>

        <div style={{ background:COLORS.surface,border:`1px solid ${COLORS.border}`,borderRadius:16,padding:"28px 28px 24px" }}>
          <div style={{ display:"flex",gap:24,flexWrap:"wrap" }}>
            <UploadBox label="Resume" value={resume} onChange={setResume} icon="📄" />
            <UploadBox label="Job Description" value={jd} onChange={setJd} icon="💼" />
          </div>

          {error && <div style={{ color:COLORS.warn,fontSize:13,marginTop:12,background:"#ff6b6b10",border:`1px solid #ff6b6b30`,borderRadius:8,padding:"10px 14px" }}>{error}</div>}

          {loading && streamText && (
            <div style={{ marginTop:16,background:COLORS.bg,border:`1px solid ${COLORS.border}`,borderRadius:10,padding:"12px 16px",fontSize:12,color:COLORS.muted,fontFamily:"'Courier New',monospace",maxHeight:70,overflow:"hidden",lineHeight:1.5 }}>
              <span style={{ color:COLORS.accent }}>▶ </span>{streamText.slice(-200)}<span style={{ color:COLORS.accent }}>█</span>
            </div>
          )}

          <button onClick={analyze} disabled={loading}
            style={{ marginTop:20,width:"100%",padding:"15px 0",background:loading?COLORS.border:COLORS.accent,color:loading?COLORS.muted:"#0a0a0f",border:"none",borderRadius:10,fontSize:15,fontWeight:700,cursor:loading?"not-allowed":"pointer",letterSpacing:0.5,transition:"all 0.2s",fontFamily:"inherit" }}>
            {loading?`⟳  Running ${model} locally...`:"→  Analyze Match"}
          </button>
        </div>

        {result && (
          <div style={{ marginTop:28 }}>
            <div style={{ background:COLORS.surface,border:`1px solid ${COLORS.border}`,borderRadius:16,padding:28,marginBottom:20,display:"flex",flexWrap:"wrap",alignItems:"center",gap:28 }}>
              <CircleScore score={result.score} />
              <div style={{ flex:1,minWidth:200 }}>
                <div style={{ display:"inline-block",fontSize:11,letterSpacing:3,color:matchColor,background:matchColor+"15",border:`1px solid ${matchColor}40`,borderRadius:6,padding:"4px 12px",textTransform:"uppercase",marginBottom:12 }}>
                  {result.score>=70?"Strong Candidate":result.score>=40?"Moderate Fit":"Below Requirements"}
                </div>
                <p style={{ margin:"0 0 16px",fontSize:16,lineHeight:1.6,color:COLORS.text }}>{result.verdict}</p>
                <div style={{ display:"flex",gap:20,flexWrap:"wrap" }}>
                  {[["Experience",result.experienceMatch],["Education",result.educationMatch]].map(([k,v])=>(
                    <div key={k}>
                      <div style={{ fontSize:10,letterSpacing:2,color:COLORS.muted,textTransform:"uppercase" }}>{k}</div>
                      <div style={{ fontSize:13,fontWeight:600,marginTop:3,color:v==="strong"?COLORS.accent:v==="moderate"?COLORS.mid:COLORS.warn,textTransform:"capitalize" }}>{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:16,marginBottom:16 }}>
              <div style={{ background:COLORS.surface,border:`1px solid ${COLORS.border}`,borderRadius:14,padding:22 }}>
                <Section title="Matched Skills" items={result.matchedSkills} type="match" emoji="✓" />
                <Section title="Partial Matches" items={result.partialMatches} type="partial" emoji="~" />
              </div>
              <div style={{ background:COLORS.surface,border:`1px solid ${COLORS.border}`,borderRadius:14,padding:22 }}>
                <Section title="Missing Skills" items={result.missingSkills} type="missing" emoji="✗" />
              </div>
            </div>

            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:16,marginBottom:16 }}>
              {[{title:"Your Strengths",items:result.highlights,color:COLORS.accent,emoji:"★"},{title:"Gaps to Address",items:result.gaps,color:COLORS.warn,emoji:"△"}].map(({title,items,color,emoji})=>(
                <div key={title} style={{ background:COLORS.surface,border:`1px solid ${COLORS.border}`,borderRadius:14,padding:22 }}>
                  <div style={{ fontSize:11,letterSpacing:2,color:COLORS.muted,textTransform:"uppercase",marginBottom:12 }}>{emoji} {title}</div>
                  {items?.map((item,i)=>(
                    <div key={i} style={{ display:"flex",gap:10,alignItems:"flex-start",marginBottom:9 }}>
                      <span style={{ color,fontSize:14,marginTop:1,flexShrink:0 }}>{emoji}</span>
                      <span style={{ fontSize:13,color:COLORS.text,lineHeight:1.5 }}>{item}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {result.tip && (
              <div style={{ background:COLORS.accentDim,border:`1px solid ${COLORS.accent}40`,borderRadius:12,padding:"16px 20px",display:"flex",gap:12,alignItems:"flex-start" }}>
                <span style={{ fontSize:18 }}>💡</span>
                <div>
                  <div style={{ fontSize:10,letterSpacing:2,color:COLORS.accent,textTransform:"uppercase",marginBottom:4 }}>Pro Tip</div>
                  <div style={{ fontSize:14,color:COLORS.text,lineHeight:1.6 }}>{result.tip}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
