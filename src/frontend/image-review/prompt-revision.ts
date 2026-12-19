type Wording = {prompt:string;negative:string};

/** Raw editor lengths, not token counts or a semantic fidelity assessment. */
export function promptRevisionSummary(previous:Wording,current:Wording){
  const positive={before:previous.prompt.length,after:current.prompt.length,changed:previous.prompt!==current.prompt};
  const negative={before:previous.negative.length,after:current.negative.length,changed:previous.negative!==current.negative};
  const before=positive.before+negative.before,after=positive.after+negative.after;
  return {before,after,delta:after-before,positive,negative};
}

/** Show the differing span without interpreting or rewriting the user's prose. */
export function changedWording(before:string,after:string):string {
 if(before===after)return "Unchanged";
 const a=Array.from(before),b=Array.from(after);
 let start=0,end=0;
 while(start<a.length&&start<b.length&&a[start]===b[start])start++;
 while(end<a.length-start&&end<b.length-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 const span=(s:string[])=>{
   const part=s.slice(start,s.length-end);
   return (part.slice(0,600).join("")||"(empty)")+(part.length>600?"…":"");
 };
 return "Previous · "+span(a)+"\nNew · "+span(b);
}
