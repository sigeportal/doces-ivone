unit UnitSubProdutos.Controller;

interface
uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  TSubProdutosController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse);
    class procedure Post(Req: THorseRequest; Res: THorseResponse);
    class procedure Put(Req: THorseRequest; Res: THorseResponse);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse);
  end;

implementation

{ TSubProdutosController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitSubProdutos.Model,
  UnitConstants,
  UnitTabela.Helpers, UnitPdvSchema.Service;

class procedure TSubProdutosController.Delete(Req: THorseRequest; Res: THorseResponse);
var
  SubProdutos: TSubProdutos;
  id: Integer;
  Query: iQuery;

begin
  try
    id := Req.Params.Items['id'].ToInteger();
    SubProdutos := TSubProdutos.Create(TDatabase.Connection);
    SubProdutos.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    SubProdutos.DisposeOf;
  end;
end;

class procedure TSubProdutosController.Get(Req: THorseRequest; Res: THorseResponse);
var
  SubProdutos: TSubProdutos;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros, ValoresFiltro: TStringList;
  ParamName, ParamValue, QueryParams: string;
  Idx, Limite, Pagina, Pular: Integer;
  SQLBase, WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  SubProdutos := TSubProdutos.Create(TDatabase.Connection);
  SubProdutos.CriaTabela;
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
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT SUB_CODIGO FROM SUBPRODUTOS', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT SUB_CODIGO FROM SUBPRODUTOS';

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);
      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;
      if not TPdvSchemaService.IsAllowedColumn(ParamName, ['SUB_CODIGO', 'SUB_COD_PRO', 'SUB_VALOR', 'SUB_DESCRICAO', 'SUB_PESO']) then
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
    Query.Add('ORDER BY SUB_CODIGO');
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);
    Query.Open;

    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      SubProdutos.BuscaDadosTabela(Query.Dataset.FieldByName('SUB_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(SubProdutos.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
    Filtros.Free;
    SubProdutos.DisposeOf;
  end;
end;

class procedure TSubProdutosController.GetForID(Req: THorseRequest; Res: THorseResponse);
var SubProdutos: TSubProdutos;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    SubProdutos := TSubProdutos.Create(TDatabase.Connection);
    SubProdutos.CriaTabela;
    SubProdutos.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(SubProdutos.ToJsonObject);
  finally
    SubProdutos.DisposeOf;
  end;
end;

class procedure TSubProdutosController.Post(Req: THorseRequest; Res: THorseResponse);
var SubProdutos: TSubProdutos;
begin
  try
    SubProdutos := TSubProdutos.Create(TDatabase.Connection).fromJson<TSubProdutos>(Req.Body);
    SubProdutos.CriaTabela;
    if SubProdutos.Codigo = 0 then
        SubProdutos.Codigo := GeraCodigo('SUBPRODUTOS', 'SUB_CODIGO');
    SubProdutos.SalvaNoBanco(1);
    Res.Send<TJSONObject>(SubProdutos.ToJsonObject);
  finally
    SubProdutos.DisposeOf;
  end;
end;

class procedure TSubProdutosController.Put(Req: THorseRequest; Res: THorseResponse);
var SubProdutos: TSubProdutos;
begin
  try
    SubProdutos := TSubProdutos.Create(TDatabase.Connection).fromJson<TSubProdutos>(Req.Body);
    SubProdutos.CriaTabela;
    SubProdutos.SalvaNoBanco(1);
    Res.Send<TJSONObject>(SubProdutos.ToJsonObject);
  finally
    SubProdutos.DisposeOf;
  end;
end;

class procedure TSubProdutosController.Router;
begin
  THorse.Group
        .Prefix('/v1')
        .Route('/subprodutos/produtos/:id')      //Get all subprodutos
          .Get(Get)
          .Post(Post)                                      // rota: /sub/produtos/:id ?
          .Put(Put)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/subprodutos/:id')  // get subproduto especifico
          .Get(GetForID)
          .Delete(Delete)
        .&End
end;

initialization
    Swagger
	.BasePath('v1')
    .Path('/subprodutos/produtos/{id}')
      .Tag('SubProdutos')
      .GET('Lista Todos(as)', 'Lista todos(as) os(as) SubProdutoss')
        .AddParamPath('id', 'Id do produto')
          .Schema(SWAG_INTEGER)
          .Required(True)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TSubProdutos)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .POST('Criar SubProdutos', 'Cria um(a) novo(a) SubProdutos')
        .AddParamBody('Dados do(a) SubProdutos', 'SubProdutos')
          .Required(True)
          .Schema(TSubProdutos)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TSubProdutos)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .PUT('Atualiza SubProdutos', 'Atualiza os dados de um(a) SubProdutos')
        .AddParamBody('Dados do(a) SubProdutos', 'SubProdutos')
          .Required(True)
          .Schema(TSubProdutos)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(TSubProdutos)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('/subprodutos/{id}')
      .Tag('SubProdutos')
      .GET('Obtem um(a) SubProdutos')
        .AddParamPath('id', 'Id do(a) SubProdutos para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TSubProdutos)
        .&End
        .AddResponse(404, 'SubProdutos n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .DELETE('Apagar um(a) SubProdutos')
        .AddParamPath('id', 'id do(a) SubProdutos para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'SubProdutos n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End

end.
