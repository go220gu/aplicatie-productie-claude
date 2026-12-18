/// <reference path="../pb_data/types.d.ts" />
/** New module only. Never modifies orders, estimates or existing role grants. */
migrate((app) => {
  const userCollection = app.findCollectionByNameOrId('users');
  const grant = (levels) => '@request.auth.id != "" && (@request.auth.roluri:each ?= "admin" || ((@request.auth.roluri:each ?= @collection.role_permissions:standard.role_id || @request.auth.roluri:each ?= @collection.role_permissions:standard.role_name) && (' + levels.map(level => '@collection.role_permissions:standard.permissions.produse_standard ?= "' + level + '"').join(' || ') + ')))';
  const read = grant(['view', 'edit']);
  const edit = grant(['edit']);
  const author = {name:'created_by',type:'relation',collectionId:userCollection.id,maxSelect:1,required:true,cascadeDelete:false};
  const dates = [{name:'created',type:'autodate',onCreate:true,onUpdate:false},{name:'updated',type:'autodate',onCreate:true,onUpdate:true}];
  const products = new Collection({
    name:'produse_standard',type:'base',listRule:read,viewRule:read,
    createRule:edit+' && @request.body.created_by = @request.auth.id',
    updateRule:edit+' && (@request.body.created_by:isset = false || @request.body.created_by = created_by)',deleteRule:null,
    fields:[
      {name:'name',type:'text',required:true,max:180,presentable:true},
      {name:'code',type:'text',max:80},{name:'category',type:'text',max:100},
      {name:'data',type:'json',required:true,maxSize:500000},
      {name:'archived',type:'bool'},
      {name:'images',type:'file',maxSelect:8,maxSize:8388608,mimeTypes:['image/jpeg','image/png','image/webp'],protected:false,thumbs:['600x450','1200x900']},
      author,...dates,
    ],
    indexes:['CREATE UNIQUE INDEX idx_standard_product_code ON produse_standard (code) WHERE code != \'\'','CREATE INDEX idx_standard_product_category ON produse_standard (category, archived)'],
  });
  app.save(products);
  const offers = new Collection({
    name:'oferte_standard',type:'base',listRule:read,viewRule:read,
    createRule:edit+' && @request.body.created_by = @request.auth.id',
    // Quotes are immutable snapshots; later product edits never rewrite issued PDFs.
    updateRule:null,deleteRule:null,
    fields:[
      {name:'reference',type:'text',required:true,max:80,presentable:true},
      {name:'client',type:'text',required:true,max:200},
      {name:'content',type:'json',required:true,maxSize:500000},
      {name:'document',type:'file',required:true,maxSelect:1,maxSize:20971520,mimeTypes:['application/pdf'],protected:true},
      {...author},...dates.map(field=>({...field})),
    ],indexes:['CREATE UNIQUE INDEX idx_standard_offer_reference ON oferte_standard (reference)'],
  });
  return app.save(offers);
}, (app) => {
  app.delete(app.findCollectionByNameOrId('oferte_standard'));
  app.delete(app.findCollectionByNameOrId('produse_standard'));
});
