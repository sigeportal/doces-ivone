unit UnitEntregador.Controller;

interface
uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  TEntregadorController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse);
    class procedure Post(Req: THorseRequest; Res: THorseResponse);
    class procedure Put(Req: THorseRequest; Res: THorseResponse);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse);
  end;

implementation

{ TEntregadorController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitEntregador.Model,
  UnitConstants,
  UnitTabela.Helpers, UnitPdvSchema.Service;

class procedure TEntregadorController.Delete(Req: THorseRequest; Res: THorseResponse);
var Entregador: TEntregador;
  id: Integer;
begin
  try
    id := Req.Params.Items['id'].ToInteger();
    Entregador := TEntregador.Create(TDatabase.Connection);
    Entregador.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    Entregador.DisposeOf;
  end;
end;

class procedure TEntregadorController.Get(Req: THorseRequest; Res: THorseResponse);
var
  Entregador: TEntregador;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros, ValoresFiltro: TStringList;
  ParamName, ParamValue, QueryParams: string;
  Idx, Limite, Pagina, Pular: Integer;
  SQLBase, WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  Entregador := TEntregador.Create(TDatabase.Connection);
  Entregador.CriaTabela;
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
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT ENT_CODIGO FROM ENTREGADOR', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT ENT_CODIGO FROM ENTREGADOR';

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);
      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;
      if not TPdvSchemaService.IsAllowedColumn(ParamName, ['ENT_CODIGO', 'ENT_NOME', 'ENT_TELEFONE']) then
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
    Query.Add('ORDER BY ENT_CODIGO');
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);
    Query.Open;

    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      Entregador.BuscaDadosTabela(Query.Dataset.FieldByName('ENT_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(Entregador.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
    Filtros.Free;
    Entregador.DisposeOf;
  end;
end;

class procedure TEntregadorController.GetForID(Req: THorseRequest; Res: THorseResponse);
var Entregador: TEntregador;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    Entregador := TEntregador.Create(TDatabase.Connection);
    Entregador.CriaTabela;
    Entregador.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(Entregador.ToJsonObject);
  finally
    Entregador.DisposeOf;
  end;
end;

class procedure TEntregadorController.Post(Req: THorseRequest; Res: THorseResponse);
var Entregador: TEntregador;
begin
  try
    Entregador := TEntregador.Create(TDatabase.Connection).fromJson<TEntregador>(Req.Body);
    Entregador.CriaTabela;
    if Entregador.Codigo = 0 then
        Entregador.Codigo := GeraCodigo('ENTREGADOR', 'ENT_CODIGO');
    Entregador.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Entregador.ToJsonObject);
  finally
    Entregador.DisposeOf;
  end;
end;

class procedure TEntregadorController.Put(Req: THorseRequest; Res: THorseResponse);
var Entregador: TEntregador;
begin
  try
    Entregador := TEntregador.Create(TDatabase.Connection).fromJson<TEntregador>(Req.Body);
    Entregador.CriaTabela;
    Entregador.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Entregador.ToJsonObject);
  finally
    Entregador.DisposeOf;
  end;
end;

class procedure TEntregadorController.Router;
begin
  THorse.Group
        .Prefix('/v1')
        .Route('/entregador')
          .Get(Get)
          .Post(Post)
          .Put(Put)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/entregador/:id')
          .Get(GetForID)
          .Delete(Delete)
        .&End
end;

initialization
    Swagger
	.BasePath('v1')
    .Path('entregador')
      .Tag('Entregador')
      .GET('Lista Todos(as)', 'Lista todos(as) os(as) Entregadors')
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TEntregador)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .POST('Criar Entregador', 'Cria um(a) novo(a) Entregador')
        .AddParamBody('Dados do(a) Entregador', 'Entregador')
          .Required(True)
          .Schema(TEntregador)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TEntregador)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .PUT('Atualiza Entregador', 'Atualiza os dados de um(a) Entregador')
        .AddParamBody('Dados do(a) Entregador', 'Entregador')
          .Required(True)
          .Schema(TEntregador)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(TEntregador)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('entregador/{id}')
      .Tag('Entregador')
      .GET('Obtem um(a) Entregador')
        .AddParamPath('id', 'Id do(a) Entregador para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TEntregador)
        .&End
        .AddResponse(404, 'Entregador n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .DELETE('Apagar um(a) Entregador')
        .AddParamPath('id', 'id do(a) Entregador para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'Entregador n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End

end.
