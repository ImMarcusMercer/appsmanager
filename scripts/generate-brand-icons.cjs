// All platform icons are derived from the official SVG, not separate artwork.
const fs=require('node:fs/promises');
const sharp=require('sharp');
async function main(){
 const svg=await fs.readFile('public/find-logo.svg');
 await fs.writeFile('src/app/icon.svg',svg);
 // A warm light surface keeps the forest-green mark legible on dark browser chrome.
 const raster=size=>sharp(svg,{density:384}).resize(size,size).flatten({background:'#F8F8F3'}).ensureAlpha().png().toBuffer();
 await fs.writeFile('src/app/apple-icon.png',await raster(180));
 const sizes=[16,32,48],images=await Promise.all(sizes.map(raster));
 const directory=Buffer.alloc(6+16*sizes.length);directory.writeUInt16LE(1,2);directory.writeUInt16LE(sizes.length,4);
 let offset=directory.length;
 images.forEach((png,index)=>{const entry=6+16*index;directory[entry]=sizes[index];directory[entry+1]=sizes[index];directory.writeUInt16LE(1,entry+4);directory.writeUInt16LE(32,entry+6);directory.writeUInt32LE(png.length,entry+8);directory.writeUInt32LE(offset,entry+12);offset+=png.length;});
 await fs.writeFile('src/app/favicon.ico',Buffer.concat([directory,...images]));
 console.log('Generated FIND SVG, multi-size favicon, and Apple touch icon.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
