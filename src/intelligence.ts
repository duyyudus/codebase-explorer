export type Selection={path:string;symbol?:number}
export type Evidence={path:string;line:number;text:string;kind:"source"|"definition"|"import"|"inferred link"}
export type Context={subject:string;evidence:Evidence[];sampled:boolean}
export type Explanation={summary:string;citations:Evidence[];sampled:boolean}
