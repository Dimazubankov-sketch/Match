export const ATTACHMENT_ACCEPT="*/*",formatBytes=(n:number)=>n<1024?n+" Б":n<1048576?Math.ceil(n/1024)+" КБ":(n/1048576).toFixed(1)+" МБ"
