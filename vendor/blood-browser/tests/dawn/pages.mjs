// Alternate Shopify page templates. The header group is shared; mount it
// as a group rather than inserting announcement bars in the page template.
function section(type, settings, entries = []) {
  const part = { type, settings };
  if (entries.length) {
    part.blocks = Object.fromEntries(entries.map(([type,settings],i)=>['b'+i,{type,settings}]));
    part.block_order = Object.keys(part.blocks);
  }
  return part;
}
const template = sections => ({sections, order:Object.keys(sections)});
const art = i => 'shopify://shop_images/study-'+i+'.svg';
export const header = {type:'header', name:'Header', ...template({
  dispatch:section('announcement-bar',{
    enable_country_selector:false, enable_language_selector:false, show_social:false,
    auto_rotate:false, color_scheme:'scheme-3', show_line_separator:true
  }, ['Free delivery on print orders over $50','Visit the open studio on Saturdays'].map(text=>
    ['announcement',{text,link:'/pages/studio'}]))
})};
const grid = section('multicolumn',{
  title:'Colour studies', heading_size:'h1', columns_desktop:3, columns_mobile:'1',
  swipe_on_mobile:true, image_width:'full', image_ratio:'square', column_alignment:'left',
  background_style:'none', button_label:'See all prints',button_link:'/collections/all'
}, [
  ['Tidal pool','Overlapping washes of blue and soft grey.'],
  ['Lemon hour','Cut paper, with a bright splash of sunlight.'],
  ['River bend','A quiet study in clay and green.']
].map(([title,text],i)=>['column',{title,text:'<p>'+text+'</p>',image:art(i),link_label:'View print',link:'/collections/all'}]));
export const pages = {
  studio:template({
    hero:section('slideshow',{slide_height:'small', auto_rotate:false, slider_visual:'counter',
      show_text_below:true},['Fresh from the studio','A season of colour'].map((heading,i)=>
      ['slide',{image:art(i+3),heading,subheading:'Small editions, printed by hand.',button_label:'Explore prints',
        link:'/collections/all',box_align:'middle-left',show_text_box:true,heading_size:'h1',color_scheme:'scheme-1'}])),
    prints:grid
  }),
  journal:template({
    notes:section('rich-text',{color_scheme:'scheme-2',content_alignment:'center'},[
      ['heading',{heading:'Notes from the print room',heading_size:'h1'}],
      ['text',{text:'<p>Meet the artists, discover their favourite tools and find a workshop near you.</p>'}],
      ['button',{button_label:'Read the journal',button_link:'/blogs/news',button_label_2:'Visit the studio',
        button_link_2:'/pages/studio',button_style_secondary_2:true}]
    ]),
    prints:grid
  })
};
