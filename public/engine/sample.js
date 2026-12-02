/* ---------- built-in content ---------- */
const SAMPLE={title:'How a motor works',scenes:[
 {say:"An electric motor turns electricity into spinning motion. Let's build one on the board, one piece at a time.",clear:true,draw:[
  {t:'text',text:'How an electric motor works',at:[6,0.9],size:'xl',color:'blue',underline:true,cue:'electric motor'},
  {t:'icon',name:'battery',at:[2,3.6],size:2.2,label:'electricity',color:'orange',cue:'electricity'},
  {t:'arrow',from:[3.4,3.6],to:[4.7,3.6],cue:'into'},
  {t:'circle',at:[6,3.6],r:1.2,label:'motor',color:'blue'},
  {t:'arrow',from:[7.3,3.6],to:[8.6,3.6]},
  {t:'icon',name:'gear',at:[10,3.6],size:2,label:'spinning',color:'green',anim:'spin',cue:'spinning motion'}]},
 {say:"Inside, there are two magnets facing each other. One side is a north pole, and the other is a south pole.",clear:true,draw:[
  {t:'text',text:'Step 1: two magnets',at:[6,0.9],size:'xl',color:'blue',cue:'two magnets'},
  {t:'box',at:[2,3.6],w:1.5,h:2.8,label:'N',color:'red',cue:'north'},
  {t:'box',at:[10,3.6],w:1.5,h:2.8,label:'S',color:'blue',cue:'south'},
  {t:'arrow',from:[3,2.9],to:[9,2.9],color:'purple',flow:true,cue:'facing'},
  {t:'arrow',from:[3,4.3],to:[9,4.3],color:'purple',flow:true},
  {t:'text',text:'magnetic field',at:[6,6.2],size:'m',color:'purple'}]},
 {say:"Between them, we hang a loop of wire on an axle, so it is free to turn.",clear:false,draw:[
  {t:'icon',name:'loop',at:[6,3.6],size:2.4,label:'wire loop',color:'green',id:'loop',cue:'loop of wire'}]},
 {say:"When electric current flows through the wire, the magnets push one side of the loop up, and the other side down.",clear:false,draw:[
  {t:'highlight',target:'loop',color:'orange',pulse:true,cue:'loop'},
  {t:'arrow',from:[5,4.1],to:[5,3.1],color:'red',label:'push up',side:'left',cue:'up'},
  {t:'arrow',from:[7,3.1],to:[7,4.1],color:'red',label:'push down',cue:'down'}]},
 {say:"Those opposite pushes twist the loop around, and it starts to spin!",clear:false,draw:[
  {t:'text',text:'it spins!',at:[6,1.7],size:'l',color:'green',cue:'spin'},
  {t:'animate',target:'loop',anim:'spin',cue:'starts to spin'}]},
 {say:"There is a catch. Halfway round, the pushes would reverse. A split ring called a commutator flips the current every half turn, so the loop keeps going.",clear:true,draw:[
  {t:'text',text:'The commutator trick',at:[6,0.9],size:'xl',color:'blue',cue:'catch'},
  {t:'icon',name:'commutator',at:[3,3.6],size:2.4,label:'commutator',color:'ink',cue:'split ring'},
  {t:'arrow',from:[4.6,3.6],to:[7,3.6],label:'flips current',color:'red',cue:'flips'},
  {t:'icon',name:'loop',at:[9,3.6],size:2.4,label:'keeps spinning',color:'green',anim:'spin',cue:'keeps going'}]},
 {say:"To recap: magnets make a field, current flows in the wire, the pushes twist the loop, and the commutator keeps it turning. That is a motor!",clear:true,draw:[
  {t:'text',text:'Recap',at:[6,0.9],size:'xl',color:'blue',underline:true},
  {t:'icon',name:'check',at:[2.4,2.3],size:.8,color:'green',cue:'magnets'},
  {t:'text',text:'magnets make a field',at:[3.1,2.3],size:'m',align:'left',cue:'magnets'},
  {t:'icon',name:'check',at:[2.4,3.4],size:.8,color:'green',cue:'current'},
  {t:'text',text:'current flows in the wire',at:[3.1,3.4],size:'m',align:'left',cue:'current'},
  {t:'icon',name:'check',at:[2.4,4.5],size:.8,color:'green',cue:'twist'},
  {t:'text',text:'pushes twist the loop',at:[3.1,4.5],size:'m',align:'left',cue:'twist'},
  {t:'icon',name:'check',at:[2.4,5.6],size:.8,color:'green',cue:'commutator'},
  {t:'text',text:'commutator keeps it turning',at:[3.1,5.6],size:'m',align:'left',cue:'commutator'}]}
]};
SAMPLE.scenes.forEach((s,i)=>{s.beat=i+1});   // one scene per beat
SAMPLE.plan={title:'How a motor works',lang:'en',goal:'See how electricity and magnets together make something spin',
  beats:['An electric motor turns electricity into spinning','Two magnets create a magnetic field','A wire loop hangs between the magnets','Current makes the magnets push the loop','The opposite pushes make the loop spin','A commutator flips the current to keep it going','Recap: field, current, push, commutator'],
  terms:['magnetic field','wire loop','current','commutator']};
SAMPLE.quiz=[
 {q:'Why does a motor need a commutator?',key:'It flips the current every half turn so the pushes keep turning the loop the same way',
  hint1:'Think about what happens to the pushes once the loop is halfway round.',
  hint2:'Halfway round, the side that was pushed up is now on the other side, so the same push would turn the loop back.',
  explain:'Without it the pushes would reverse halfway round and the loop would only rock back and forth. The commutator flips the current every half turn, so the push always turns the loop the same way.',
  example:{say:'Think of pushing a child on a swing. Push only as it moves away from you and it keeps going. Push at the wrong moment and it stops.',clear:true,draw:[
    {t:'text',text:'Push at the right time',at:[6,0.9],size:'l',color:'blue'},
    {t:'box',at:[3.2,3.6],w:3.4,h:1.5,label:'right time: keeps going',color:'green',cue:'keeps going'},
    {t:'box',at:[8.8,3.6],w:3.4,h:1.5,label:'wrong time: stops',color:'red',cue:'stops'}]}},
 {q:'What makes the wire loop start to spin?',key:'The magnets push the two sides of the loop in opposite directions when current flows',
  hint1:'Think about what the current in the wire and the magnets do to each side of the loop.',
  hint2:'One side of the loop is pushed up and the other is pushed down at the same moment.',
  explain:'When current flows, the magnets push one side of the loop up and the other side down. Those opposite pushes twist the loop around.',
  example:{say:'Imagine turning a steering wheel. One hand pushes up on one side while the other pushes down on the other side, and the wheel turns.',clear:true,draw:[
    {t:'text',text:'Opposite pushes turn it',at:[6,0.9],size:'l',color:'blue'},
    {t:'circle',at:[6,3.6],r:1.3,label:'wheel',color:'ink'},
    {t:'arrow',from:[4,4.6],to:[4,2.8],color:'green',label:'up',side:'left'},
    {t:'arrow',from:[8,2.8],to:[8,4.6],color:'red',label:'down'}]}}
];

/* ---------- a data structures and algorithms sample: binary search, traced step by step ---------- */
const A7=[2,5,8,12,16,23,38];
const bs=(range,probe,cue,found)=>({t:'arrayState',target:'arr',range,probe,cue,found});
const comparison=(text,cue,color='orange')=>({t:'text',id:'comparison',text,cue,color,at:[6,4.5],size:'l'});
const BS_CODE=['lo, hi = 0, len(a) - 1','while lo <= hi:','  mid = (lo + hi) // 2','  if a[mid] == x: return mid','  if a[mid] < x: lo = mid + 1','  else: hi = mid - 1','return -1'];
const SAMPLE_DSA={title:'Binary search',scenes:[
 {say:"Imagine finding a word in a dictionary. You open it in the middle, decide which half the word is in, and throw the other half away. That is binary search.",clear:true,draw:[
  {t:'text',text:'Binary search',at:[6,0.9],size:'xl',color:'blue',underline:true,cue:'binary search'},
  {t:'array',at:[6,3.1],items:A7,id:'intro',cue:'dictionary'},
  {t:'arrayState',target:'intro',range:[0,6],probe:3,cue:'middle'},
  {t:'arrayState',target:'intro',range:[4,6],probe:5,cue:'throw'}]},
 {say:"Find 38 in this sorted array. The shaded range runs from lo on the left to hi on the right.",clear:true,draw:[
  {t:'text',text:'Find 38',at:[6,0.9],size:'xl',color:'blue'},
  {t:'array',at:[6,2.6],items:A7,id:'arr',cue:'sorted array'},bs([0,6],null,'shaded range')]},
 {say:"The middle value is 12. It's smaller than 38, so rule out 12 and everything to its left.",clear:false,draw:[
  bs([0,6],3,'middle value'),comparison('12 < 38','smaller than'),bs([4,6],null,'rule out')]},
 {say:"The next middle value is 23. That's still smaller than 38, so narrow the range again.",clear:false,draw:[
  bs([4,6],5,'middle value'),comparison('23 < 38','still smaller'),bs([6,6],null,'narrow')]},
 {say:"The range contains one value now. It's 38. We found the target in three comparisons.",clear:false,draw:[
  bs([6,6],6,'38',true),comparison('38 = 38','found','green')]},
 {say:"Here is the whole idea in code. We keep looking while lo has not passed hi, and each round we look at the middle.",clear:true,draw:[
  {t:'text',text:'The code',at:[6,0.9],size:'xl',color:'blue'},
  {t:'code',at:[6,3.6],lines:BS_CODE,mark:2,id:'code'}]},
 {say:"If the middle value is too small, we move lo up past it. Otherwise we move hi down below it. Either way, half the array is gone.",clear:false,draw:[
  {t:'erase',target:'code'},
  {t:'code',at:[6,3.6],lines:BS_CODE,mark:4,id:'code'}]},
 {say:"How fast is it? Each step halves the search space, so the time is O of log n. A million items need only about twenty steps, and it uses constant extra space.",clear:true,draw:[
  {t:'text',text:'How fast?',at:[6,0.9],size:'xl',color:'blue'},
  {t:'text',text:'time: O(log n)',at:[6,2.7],size:'l',color:'green',cue:'O of log n'},
  {t:'text',text:'1,000,000 items = about 20 steps',at:[6,4.1],size:'m',color:'ink',cue:'million'},
  {t:'text',text:'extra space: O(1)',at:[6,5.4],size:'l',color:'purple',cue:'constant extra space'}]},
 {say:"One catch: the array must be sorted. On an unsorted array, binary search can throw away the half that holds the answer.",clear:true,draw:[
  {t:'text',text:'Must be sorted!',at:[6,0.9],size:'xl',color:'red'},
  {t:'array',at:[6,3.2],items:[9,2,7,4,1,8,3],ptr:{lo:0,hi:6},cue:'unsorted'}]},
 {say:"To recap: keep lo and hi, look at the middle, discard half each time. It needs a sorted array and runs in O of log n.",clear:true,draw:[
  {t:'text',text:'Recap',at:[6,0.9],size:'xl',color:'blue',underline:true},
  {t:'text',text:'look at the middle',at:[6,2.5],size:'l',color:'ink',cue:'middle'},
  {t:'text',text:'discard half',at:[6,3.8],size:'l',color:'green',cue:'half'},
  {t:'text',text:'sorted array, O(log n)',at:[6,5.1],size:'l',color:'purple',cue:'O of log n'}]}
]};
SAMPLE_DSA.scenes.forEach((s,i)=>{s.beat=[1,2,3,3,3,4,4,5,6,7][i]});
SAMPLE_DSA.plan={title:'Binary search',lang:'en',goal:'Find a value in a sorted array by halving the search space each step',
  beats:['Find a word in a dictionary: look in the middle','Two pointers, lo and hi, on a sorted array','Step through the example, discarding half each time','The code, line by line','Why it is O(log n)','The catch: it needs a sorted array','Recap'],
  terms:['sorted array','lo','mid','hi','O(log n)']};
SAMPLE_DSA.quiz=[
 {q:'Why does binary search need the array to be sorted?',key:'Looking at the middle only tells you which half to keep if the values are in order',
  hint1:'Think about what the middle value tells you about everything to its left and right.',
  hint2:'If the values are in order, a middle value smaller than the target means the target cannot be on the left.',
  explain:'Binary search discards half the array by comparing the target with the middle value. That only works if everything left of the middle is smaller and everything right is larger, so the array must be sorted.',
  example:{say:'Look at a phone book: names are in order, so opening it in the middle tells you which half to keep. Shuffle the pages and the middle tells you nothing.',clear:true,draw:[
    {t:'text',text:'Order makes halving work',at:[6,0.9],size:'l',color:'blue'},
    {t:'array',at:[6,3.2],items:['Ann','Bo','Cy','Di','Ed'],hl:[2]}]}},
 {q:'Why is binary search O(log n) and not O(n)?',key:'Each step halves the remaining search space, so n items need about log n steps',
  hint1:'Think about how much of the array is left after each comparison.',
  hint2:'After one step half is left, after two a quarter, and so on, until one item remains.',
  explain:'Every comparison throws away half of what is left. Halving n items down to one takes about log base 2 of n steps, which is why a million items need only about twenty.',
  example:{say:'Think of guessing a number from one to a hundred. Asking higher or lower halves the range each time, so about seven guesses always win.',clear:true,draw:[
    {t:'text',text:'Halve the range each guess',at:[6,0.9],size:'l',color:'blue'},
    {t:'array',at:[6,3.2],items:[100,50,25,13,7,4,1],hl:[6],indices:false}]}}
];

const SAMPLE_MATH={title:'What a derivative measures',scenes:[
  {say:'This curve is y equals x squared. The blue point marks x equal to one half. How steep is the curve right there?',clear:true,draw:[
    {t:'text',text:'Slope at a point',at:[6,.9],size:'xl',color:'blue'},
    {t:'graph',at:[6.2,3.8],w:6.5,h:3.6,curve:'square',xlabel:'x (0 to 1)',ylabel:'y = x²',id:'curve'},
    {t:'graphSecant',target:'curve',from:.5,to:1,cue:'blue point'}]},
  {say:'The orange line measures the slope between two points. Slide the orange point closer and see the line flatten.',draw:[
    {t:'graphSecant',target:'curve',from:.5,to:.75,cue:'slide'},
    {t:'text',text:'Secant',at:[9.9,2.4],size:'m',color:'orange',id:'lineName'}]},
  {say:'As the gap goes to zero, the line settles into the tangent. Its slope is the derivative at the blue point.',pause:1,draw:[
    {t:'graphSecant',target:'curve',from:.5,to:.5,cue:'gap goes to zero'},
    {t:'text',text:'Tangent',at:[9.9,2.4],size:'m',color:'orange',id:'lineName',cue:'tangent'}]},
  {say:'For x squared, the derivative is two x. At x equal to one half, the slope is one.',pause:1,draw:[
    {t:'text',text:'2 × ½ = 1',at:[3.3,2.4],size:'l',color:'green',cue:'slope is one'}]}
],quiz:[
  {q:'What does the derivative measure at the blue point?',key:'The slope of the tangent to the curve at that point',
    hint1:'Think about the slope the orange line approaches as the gap closes.',
    hint2:'The orange line becomes a tangent when the two points meet.',
    explain:'The derivative is the slope of the tangent at the point.'}
]};
