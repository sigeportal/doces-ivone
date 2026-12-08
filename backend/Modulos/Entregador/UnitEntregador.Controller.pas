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
  UnitTabela.Helpers;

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
  Filtros: TStringList;
  ParamName, ParamValue, QueryParams: string;
  i: Integer;
  Limite: Integer;
  Pagina: Integer;
  Pular: Integer;
  SQLBase: string;
  WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  Entregador := TEntregador.Create(TDatabase.Connection);
  Entregador.CriaTabela;
  Filtros := TStringList.Create;
  try
    // Obt�m par�metros de pagina��o (page e limit)
    Limite := 10; // Valor padr�o
    Pagina := 1;  // Valor padr�o (primeira p�gina)
    
    if Req.Query.ContainsKey('limit') then
      Limite := Req.Query.Items['limit'].ToInteger();
    if Req.Query.ContainsKey('page') then
      Pagina := Req.Query.Items['page'].ToInteger();
    
    // Calcula o SKIP baseado na p�gina e limite
    if Pagina < 1 then
      Pagina := 1;
    Pular := (Pagina - 1) * Limite;
    
    // Monta SELECT com pagina��o
    if Limite > 0 then
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT ENT_CODIGO FROM ENTREGADOR', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT ENT_CODIGO FROM ENTREGADOR';

    // Monta filtros din�micos
    for QueryParams in Req.Query.Dictionary.Keys do
    begin
    	ParamName := QueryParams.ToUpper;
      ParamValue := Req.Query.Items[ParamName].Replace('''', '');

      // Ignora par�metros de controle
      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;

      // Adiciona filtro com LIKE para texto
      if not ParamValue.IsEmpty then
        Filtros.Add(Format('%s LIKE %s', [ParamName, QuotedStr('%' + ParamValue + '%')]));
    end;

    // Monta SQL final
    Query.Add(SQLBase);
    if Filtros.Count > 0 then
    begin
      WhereClause := 'WHERE ' + String.Join(' OR ', Filtros.ToStringArray);
      Query.Add(WhereClause);
    end;
    Query.Add('ORDER BY ENT_CODIGO');
    Query.Open;

    // Monta JSON de retorno
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      Entregador.BuscaDadosTabela(Query.Dataset.FieldByName('ENT_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(Entregador.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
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
