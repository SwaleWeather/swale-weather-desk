const WMO={0:['☀️','Clear sky','🌙'],1:['🌤️','Mainly clear','🌙'],2:['⛅','Partly cloudy','☁️'],3:['☁️','Overcast'],45:['🌫️','Fog'],48:['🌫️','Rime fog'],
51:['🌦️','Light drizzle'],53:['🌦️','Drizzle'],55:['🌧️','Heavy drizzle'],56:['🌧️','Freezing drizzle'],57:['🌧️','Freezing drizzle'],
61:['🌧️','Light rain'],63:['🌧️','Rain'],65:['🌧️','Heavy rain'],66:['🧊','Freezing rain'],67:['🧊','Freezing rain'],
71:['🌨️','Light snow'],73:['🌨️','Snow'],75:['❄️','Heavy snow'],77:['❄️','Snow grains'],
80:['🌦️','Light showers'],81:['🌧️','Showers'],82:['⛈️','Violent showers'],85:['🌨️','Snow showers'],86:['🌨️','Heavy snow showers'],
95:['⛈️','Thunderstorm'],96:['⛈️','Thunderstorm, hail'],99:['⛈️','Severe thunderstorm']};
const WU={mph:'mph',kmh:'km/h',ms:'m/s',kn:'kn'};
const icon=(c,day=1)=>{const w=WMO[c]||['❔','Unknown'];return(!day&&w[2])?w[2]:w[0]};
const label=c=>(WMO[c]||['','Unknown'])[1];
const deg=v=>Math.round(v)+'°';
const compass=d=>['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8];
function autoTheme(c,day){
  if(c>=95)return'storm';if((c>=71&&c<=77)||c===85||c===86)return'snow';
  if((c>=51&&c<=67)||(c>=80&&c<=82))return'rain';
  if(c===3||c===45||c===48)return'cloud';return day?'clear-day':'clear-night';
}
function themeName(S,st){
  if(S.theme!=='auto')return S.theme;
  const c=st&&st.data?st.data.current:null;return autoTheme(c?c.weather_code:0,c?c.is_day:1);
}
if(typeof module!=='undefined')module.exports={WMO,WU,icon,label,deg,compass,autoTheme,themeName};
const compass16=d=>['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(d/22.5)%16];
const toMphC=(v,u)=>u==='kmh'?v/1.609344:u==='ms'?v*2.236936:u==='kn'?v*1.150779:v;
const windWord=m=>m<4?'Calm':m<13?'Light':m<25?'Moderate':m<39?'Fresh':m<55?'Strong':m<73?'Gale-force':'Storm-force';
if(typeof module!=='undefined')Object.assign(module.exports,{compass16,toMphC,windWord});
