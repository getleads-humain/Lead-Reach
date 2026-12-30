var ul = document.createElement('ul');
jQuery(root).append(ul);
for (var i=0;i<100;i++) {
  var item = document.createElement('li');
  jQuery(item).text('row '+i);
  jQuery(ul).append(item);
}
checkList();
