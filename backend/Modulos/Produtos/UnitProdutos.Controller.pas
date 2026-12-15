unit UnitProdutos.Controller;

interface
uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  TProdutosController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
  end;

implementation

{ TProdutosController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitProdutos.Model,
  UnitTabela.Helpers, UnitConstants, UnitPdvSchema.Service;

class procedure TProdutosController.Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var Produtos: TProdutos;
  id: Integer;
begin
  try
    id := Req.Params.Items['id'].ToInteger();
    Produtos := TProdutos.Create(TDatabase.Connection);
    Produtos.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    Produtos.DisposeOf;
  end;
end;

class procedure TProdutosController.Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Produtos: TProdutos;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros, ValoresFiltro: TStringList;
  ParamName, ParamValue, QueryParams: string;
  Idx, Limite, Pagina, Pular: Integer;
  SQLBase, WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  Produtos := TProdutos.Create(TDatabase.Connection);
  Filtros := TStringList.Create;
  ValoresFiltro := TStringList.Create;
  try
    Limite := 10;
    Pagina := 1;
    if Req.Query.ContainsKey('limit') then
      Limite := StrToIntDef(Req.Query.Items['limit'], 10);
    if Req.Query.ContainsKey('page') then
      Pagina := StrToIntDef(Req.Query.Items['page'], 1);
    if Pagina < 1 then
      Pagina := 1;
    Pular := (Pagina - 1) * Limite;

    if Limite > 0 then
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT PRO_CODIGO FROM PRODUTOS', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT PRO_CODIGO FROM PRODUTOS';

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);
      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;
      if not TPdvSchemaService.IsAllowedColumn(ParamName, ['PRO_CODIGO', 'PRO_NOME', 'PRO_VALOR', 'PRO_CAT', 'PRO_DESCRICAO', 'PRO_ESTADO']) then
        Continue;
      if not ParamValue.IsEmpty then
      begin
        Idx := ValoresFiltro.Count;
        ValoresFiltro.Add('%' + ParamValue + '%');
        Filtros.Add(Format('%s LIKE :FLT_%d', [ParamName, Idx]));
      end;
    end;

    Query.Add(SQLBase);
    if Filtros.Count > 0 then
    begin
      WhereClause := 'WHERE ' + String.Join(' OR ', Filtros.ToStringArray);
      Query.Add(WhereClause);
    end;
    Query.Add('ORDER BY PRO_CODIGO');
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);
    Query.Open;

    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      Produtos.BuscaDadosTabela(Query.Dataset.FieldByName('PRO_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(Produtos.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
    Filtros.Free;
    Produtos.DisposeOf;
  end;
end;

class procedure TProdutosController.GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var Produtos: TProdutos;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    Produtos := TProdutos.Create(TDatabase.Connection);
    Produtos.CriaTabela;
    Produtos.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(Produtos.ToJsonObject);
  finally
    Produtos.DisposeOf;
  end;
end;

class procedure TProdutosController.Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var Produtos: TProdutos;
begin
  try
    Produtos := TProdutos.Create(TDatabase.Connection).fromJson<TProdutos>(Req.Body);
    Produtos.CriaTabela;
    if Produtos.Codigo = 0 then
        Produtos.Codigo := GeraCodigo('PRODUTOS', 'PRO_CODIGO');
    Produtos.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Produtos.ToJsonObject);
  finally
    Produtos.DisposeOf;
  end;
end;

class procedure TProdutosController.Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var Produtos: TProdutos;
begin
  try
    Produtos := TProdutos.Create(TDatabase.Connection).fromJson<TProdutos>(Req.Body);
    Produtos.CriaTabela;
    Produtos.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Produtos.ToJsonObject);
  finally
    Produtos.DisposeOf;
  end;
end;

class procedure TProdutosController.Router;
begin
  THorse.Group
        .Prefix('/v1')
        .Route('/produtos')
          .Get(Get)
          .Post(Post)
          .Put(Put)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/produtos/:id')
          .Get(GetForID)
          .Delete(Delete)
        .&End
end;

initialization
    Swagger
	.BasePath('v1')
    .Path('produtos')
      .Tag('Produto')
      .GET('Lista Todos(as)', 'Lista todos(as) os(as) Produtos')
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TProdutos)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .POST('Criar Produto', 'Cria um(a) novo(a) Produto')
        .AddParamBody('Dados do(a) Produto', 'Produto')
          .Required(True)
          .Schema(TProdutos)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TProdutos)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .PUT('Atualiza Produto', 'Atualiza os dados de um(a) Produto')
        .AddParamBody('Dados do(a) Produto', 'Produto')
          .Required(True)
          .Schema(TProdutos)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(TProdutos)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('produtos/{id}')
      .Tag('Produto')
      .GET('Obtem um(a) Produto')
        .AddParamPath('id', 'Id do(a) Produto para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TProdutos)
        .&End
        .AddResponse(404, 'Produto n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .DELETE('Apagar um(a) Produto')
        .AddParamPath('id', 'id do(a) Produto para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'Produto n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End

end.
