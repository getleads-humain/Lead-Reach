// Minimal tree for synchronous mounts and library feature detection, not a layout engine.
var window = globalThis, self = window, navigator = {userAgent:'test'};
var location = {href:'https://example.test/'};
function noop() {}
var addEventListener = noop, removeEventListener = noop, setTimeout = noop, clearTimeout = noop;
function Node(name, type) {
  this.nodeName = name.toUpperCase();
  this.tagName = this.nodeName;
  this.nodeType = type || 1;
  this.childNodes = [];
  this.parentNode = null;
  this.style = {};
  this.attributes = {};
  this.ownerDocument = document;
}
var Element = Node, HTMLElement = Node;
function SVGElement() {}
function HTMLIFrameElement() {}
Node.prototype = {
  addEventListener: noop,
  removeEventListener: noop,
  querySelectorAll: function(){ return [] },
  getElementsByTagName: function(){ return [] },
  setAttribute: function(k,v){ this.attributes[k] = String(v) },
  getAttribute: function(k){ return this.attributes[k] || null },
  removeAttribute: function(k){ delete this.attributes[k] },
  cloneNode: function(deep){
    var n = new Node(this.nodeName, this.nodeType);
    if (deep) for(var i=0;i<this.childNodes.length;i++) n.appendChild(this.childNodes[i].cloneNode(true));
    return n;
  },
  insertBefore: function(n,b){
    if(n.parentNode) n.parentNode.removeChild(n);
    n.parentNode = this;
    if(b) this.childNodes.splice(this.childNodes.indexOf(b),0,n);
    else this.childNodes.push(n);
    return n;
  },
  appendChild: function(n){ return this.insertBefore(n,null) },
  removeChild: function(n){
    this.childNodes.splice(this.childNodes.indexOf(n),1);
    n.parentNode = null;
    return n;
  },
  get firstChild(){return this.childNodes[0] || null},
  get lastChild(){return this.childNodes[this.childNodes.length-1] || null},
  set innerHTML(s){
    this.childNodes = [];
    if(s) this.appendChild(new Node('div'));
  }
};
var document = new Node('#document',9);
document.createElement = function(n){return new Node(n)};
document.createDocumentFragment = function(){return new Node('#fragment',11)};
document.createTextNode = function(t){var n=new Node('#text',3); n.nodeValue=t; return n};
document.documentElement = new Node('html');
document.body = document.documentElement.appendChild(new Node('body'));
document.defaultView = window;
document.location = location;
document.getElementById = function(){return null};
var root = document.body.appendChild(new Node('div'));
function list(h) {
  var rows = [];
  for (var i=0;i<100;i++) rows.push(h('li',{key:i},'row '+i));
  return h('ul',null,rows);
}
function checkList() {
  var rows = root.firstChild.childNodes;
  return rows.length+':'+rows[99].textContent;
}
document.implementation = {createHTMLDocument:function(){return {body:new Node('body')}}};
