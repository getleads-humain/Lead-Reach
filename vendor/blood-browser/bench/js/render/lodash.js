var ul = root.appendChild(document.createElement('ul'));
_.forEach(_.map(_.range(100), function(i){return 'row '+i}), function(label){
  ul.appendChild(document.createElement('li')).textContent = label;
});
checkList();
