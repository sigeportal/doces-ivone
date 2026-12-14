unit UnitClientes.Controller;

interface
uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  TClientesController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse);
    class procedure Post(Req: THorseRequest; Res: THorseResponse);
    class procedure Put(Req: THorseRequest; Res: THorseResponse);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse);
  end;

implementation

{ TClientesController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitClientes.Model,
  UnitConstants,
  UnitTabela.Helpers,
  UnitValidaTokenJWT.Middleware, UnitPdvSchema.Service;

class procedure TClientesController.Delete(Req: THorseRequest; Res: THorseResponse);
var Clientes: TClientes;
  id: Integer;
begin
  try
    id := Req.Params.Items['id'].ToInteger();
    Clientes := TClientes.Create(TDatabase.Connection);
    Clientes.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    Clientes.DisposeOf;
  end;
end;

class procedure TClientesController.Get(Req: THorseRequest; Res: THorseResponse);
var
  Clientes: TClientes;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros, ValoresFiltro: TStringList;
  ParamName, ParamValue, QueryParams: string;
  Idx, Limite, Pagina, Pular: Integer;
  SQLBase, WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  Clientes := TClientes.Create(TDatabase.Connection);
  Clientes.CriaTabela;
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
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT CLI_CODIGO FROM CLIENTES', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT CLI_CODIGO FROM CLIENTES';

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);
      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;
      if not TPdvSchemaService.IsAllowedColumn(ParamName, ['CLI_CODIGO', 'CLI_NOME', 'CLI_EMAIL', 'CLI_FONE', 'CLI_ENDERECO']) then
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
    Query.Add('ORDER BY CLI_CODIGO');
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);
    Query.Open;

    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      Clientes.BuscaDadosTabela(Query.Dataset.FieldByName('CLI_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(Clientes.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
    Filtros.Free;
    Clientes.DisposeOf;
  end;
end;

class procedure TClientesController.GetForID(Req: THorseRequest; Res: THorseResponse);
var Clientes: TClientes;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    Clientes := TClientes.Create(TDatabase.Connection);
    Clientes.CriaTabela;
    Clientes.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(Clientes.ToJsonObject);
  finally
    Clientes.DisposeOf;
  end;
end;

class procedure TClientesController.Post(Req: THorseRequest; Res: THorseResponse);
var
  Clientes: TClientes;
  Codigo: Integer;
  ClienteRequest: TClientes;
  ResObj: TJSONObject;
begin
  Clientes := nil;
  ClienteRequest := nil;
  try
    Clientes := TClientes.Create(TDatabase.Connection);
    ClienteRequest := TClientes.Create.fromJson<TClientes>(Req.Body);
    if Trim(ClienteRequest.email).IsEmpty then
    begin
      Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'E-mail obrigatorio'))
         .Status(THTTPStatus.BadRequest);
      Exit;
    end;

    Clientes.CriaTabela;
    Clientes.BuscaPorCampo('CLI_EMAIL', Trim(ClienteRequest.email));
    Codigo := Clientes.codigo;
    if Codigo = 0 then
    begin
      Codigo := GeraCodigo('CLIENTES', 'CLI_CODIGO');
      Clientes.codigo := Codigo;
      Clientes.nome := ClienteRequest.nome;
      Clientes.email := Trim(ClienteRequest.email);
      Clientes.telefone := ClienteRequest.telefone;
      Clientes.endereco := ClienteRequest.endereco;
      Clientes.SalvaNoBanco(1);
    end;

    ResObj := Clientes.ToJsonObject;
    ResObj.AddPair('token', GenerateCustomerTokenJWT(Clientes.codigo));
    Res.Send<TJSONObject>(ResObj);
  finally
    ClienteRequest.Free;
    Clientes.DisposeOf;
  end;
end;

class procedure TClientesController.Put(Req: THorseRequest; Res: THorseResponse);
var
  Clientes: TClientes;
  CliId: Integer;
begin
  Clientes := nil;
  try
    Clientes := TClientes.Create(TDatabase.Connection).fromJson<TClientes>(Req.Body);
    if not IsAdminSession(Req) then
    begin
      CliId := GetCustomerIdFromSession(Req);
      if (CliId <= 0) or (Clientes.codigo <> CliId) then
      begin
        Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Acesso negado: voce so pode alterar o proprio perfil'))
           .Status(THTTPStatus.Forbidden);
        Exit;
      end;
    end;
    Clientes.CriaTabela;
    Clientes.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Clientes.ToJsonObject);
  finally
    Clientes.DisposeOf;
  end;
end;

class procedure TClientesController.Router;
begin
  THorse.Group
        .Prefix('/v1')
        .Route('/clientes')
          .Get(Get)
          .Post(Post)
          .Put(Put)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/clientes/:id')
          .Get(GetForID)
          .Delete(Delete)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/criaUsuario')
          .Post(Post)
        .&End
end;

initialization
    Swagger
	.BasePath('v1')
    .Path('clientes')
      .Tag('Clientes')
      .GET('Lista Todos(as)', 'Lista todos(as) os(as) Clientess')
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TClientes)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .POST('Criar Clientes', 'Cria um(a) novo(a) Clientes')
        .AddParamBody('Dados do(a) Clientes', 'Clientes')
          .Required(True)
          .Schema(TClientes)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TClientes)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End      
      .PUT('Atualiza Clientes', 'Atualiza os dados de um(a) Clientes')
        .AddParamBody('Dados do(a) Clientes', 'Clientes')
          .Required(True)
          .Schema(TClientes)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(TClientes)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('clientes/{id}')
      .Tag('Clientes')
      .GET('Obtem um(a) Clientes')
        .AddParamPath('id', 'Id do(a) Clientes para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TClientes)
        .&End
        .AddResponse(404, 'Clientes n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .DELETE('Apagar um(a) Clientes')
        .AddParamPath('id', 'id do(a) Clientes para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'Clientes n�o encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
  	.Path('/criaUsuario')
    	.Tag('Clientes')
      .POST('Criar usuario', 'Cria um(a) novo(a) usuario')
        .AddParamBody('Dados do(a) usuarios', 'usuario')
          .Required(True)
          .Schema(TClientes)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TClientes)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End;
  
end.
