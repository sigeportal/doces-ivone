unit UnitPedEst.Controller;

interface
uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  TPedEstController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
  end;

implementation

{ TPedEstController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitPedEst.Model,
  UnitTabela.Helpers, UnitConstants, UnitPdvSchema.Service;

class procedure TPedEstController.Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var PedEst: TPedEst;
  id: Integer;
begin
  try
    id := Req.Params.Items['id'].ToInteger();
    PedEst := TPedEst.Create(TDatabase.Connection);
    PedEst.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    PedEst.DisposeOf;
  end;
end;

class procedure TPedEstController.Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  PedEst: TPedEst;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros, ValoresFiltro: TStringList;
  ParamName, ParamValue, QueryParams: string;
  Idx, Total: Integer;
  SQLBase, WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  PedEst := TPedEst.Create(TDatabase.Connection);
  Filtros := TStringList.Create;
  ValoresFiltro := TStringList.Create;
  try
    if Req.Query.ContainsKey('total') then
    begin
      Total := StrToIntDef(Req.Query.Items['total'], 0);
      if Total > 0 then
        SQLBase := Format('SELECT FIRST %d DISTINCT PE_CODIGO FROM PED_EST', [Total])
      else
        SQLBase := 'SELECT DISTINCT PE_CODIGO FROM PED_EST';
    end
    else
      SQLBase := 'SELECT DISTINCT PE_CODIGO FROM PED_EST';

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);
      if ParamName = 'TOTAL' then
        Continue;
      if not TPdvSchemaService.IsAllowedColumn(ParamName, ['PE_CODIGO', 'PE_QUANTIDADE', 'PE_PRO', 'PE_VALOR', 'PE_NOME', 'PE_PED', 'PE_EMBALAGEM', 'PE_GRA', 'PE_ESTADO', 'PE_OBS']) then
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
    Query.Add('ORDER BY PE_CODIGO');
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);
    Query.Open;

    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      PedEst.BuscaDadosTabela(Query.Dataset.FieldByName('PE_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(PedEst.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
    Filtros.Free;
    PedEst.DisposeOf;
  end;
end;

class procedure TPedEstController.GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var PedEst: TPedEst;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    PedEst := TPedEst.Create(TDatabase.Connection);
    PedEst.CriaTabela;
    PedEst.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(PedEst.ToJsonObject);
  finally
    PedEst.DisposeOf;
  end;
end;

class procedure TPedEstController.Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var PedEst: TPedEst;
begin
  try
    PedEst := TPedEst.Create(TDatabase.Connection).fromJson<TPedEst>(Req.Body);
    PedEst.CriaTabela;
    if PedEst.Codigo = 0 then
        PedEst.Codigo := GeraCodigo('PED_EST', 'PE_CODIGO');
    PedEst.SalvaNoBanco(1);
    Res.Send<TJSONObject>(PedEst.ToJsonObject);
  finally
    PedEst.DisposeOf;
  end;
end;

class procedure TPedEstController.Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var PedEst: TPedEst;
begin
  try
    PedEst := TPedEst.Create(TDatabase.Connection).fromJson<TPedEst>(Req.Body);
    PedEst.CriaTabela;
    PedEst.SalvaNoBanco(1);
    Res.Send<TJSONObject>(PedEst.ToJsonObject);
  finally
    PedEst.DisposeOf;
  end;
end;

class procedure TPedEstController.Router;
begin
  THorse.Group
        .Prefix('/v1')
        .Route('/pedEst')
          .Get(Get)
          .Post(Post)
          .Put(Put)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/pedEst/:id')
          .Get(GetForID)
          .Delete(Delete)
        .&End
end;

initialization
    Swagger
	.BasePath('v1')
    .Path('pedEst')
      .Tag('PedEst')
      .GET('Lista Todos(as)', 'Lista todos(as) os(as) PedEsts')
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TPedEst)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .POST('Criar PedEst', 'Cria um(a) novo(a) PedEst')
        .AddParamBody('Dados do(a) PedEst', 'PedEst')
          .Required(True)
          .Schema(TPedEst)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TPedEst)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .PUT('Atualiza PedEst', 'Atualiza os dados de um(a) PedEst')
        .AddParamBody('Dados do(a) PedEst', 'PedEst')
          .Required(True)
          .Schema(TPedEst)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(TPedEst)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('pedEst/{id}')
      .Tag('PedEst')
      .GET('Obtem um(a) PedEst')
        .AddParamPath('id', 'Id do(a) PedEst para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TPedEst)
        .&End
        .AddResponse(404, 'PedEst n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .DELETE('Apagar um(a) PedEst')
        .AddParamPath('id', 'id do(a) PedEst para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'PedEst n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End

end.
