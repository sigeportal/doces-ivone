unit UnitHorarioFuncionamento.Controller;

interface
uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  THorarioFuncionamentoController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse);
    class procedure Post(Req: THorseRequest; Res: THorseResponse);
    class procedure Put(Req: THorseRequest; Res: THorseResponse);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse);
  end;

implementation

{ THorarioFuncionamentoController }

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitHorarioFuncionamento.Model,
  UnitConstants,
  UnitTabela.Helpers;

class procedure THorarioFuncionamentoController.Delete(Req: THorseRequest; Res: THorseResponse);
var HorarioFuncionamento: THorarioFuncionamento;
  id: Integer;
begin
  try
    id := Req.Params.Items['id'].ToInteger();
    HorarioFuncionamento := THorarioFuncionamento.Create(TDatabase.Connection);
    HorarioFuncionamento.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    HorarioFuncionamento.DisposeOf;
  end;
end;

class procedure THorarioFuncionamentoController.Get(Req: THorseRequest; Res: THorseResponse);
var
  HorarioFuncionamento: THorarioFuncionamento;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros: TStringList;
  ParamName, ParamValue, QueryParams: string;
  i: Integer;
  Total: Integer;
  SQLBase: string;
  WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  HorarioFuncionamento := THorarioFuncionamento.Create(TDatabase.Connection);
  HorarioFuncionamento.CriaTabela;
  Filtros := TStringList.Create;
  try
    // Monta SELECT com ou sem limite
    if Req.Query.ContainsKey('total') then
    begin
      Total := Req.Query.Items['total'].ToInteger();
      if Total > 0 then
        SQLBase := Format('SELECT FIRST %d DISTINCT HOF_CODIGO FROM HORARIO_FUNCIONAMENTO', [Total])
      else
        SQLBase := 'SELECT DISTINCT HOF_CODIGO FROM HORARIO_FUNCIONAMENTO';
    end
    else
      SQLBase := 'SELECT DISTINCT HOF_CODIGO FROM HORARIO_FUNCIONAMENTO';

    // Monta filtros dinâmicos
    for QueryParams in Req.Query.Dictionary.Keys do
    begin
    	ParamName := QueryParams.ToUpper;
      ParamValue := Req.Query.Items[ParamName].Replace('''', '');

      // Ignora parâmetros de controle como "total"
      if ParamName = 'TOTAL' then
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
    Query.Add('ORDER BY HOF_CODIGO');
    Query.Open;

    // Monta JSON de retorno
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      HorarioFuncionamento.BuscaDadosTabela(Query.Dataset.FieldByName('HOF_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(HorarioFuncionamento.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    Filtros.Free;
    HorarioFuncionamento.DisposeOf;
  end;
end;

class procedure THorarioFuncionamentoController.GetForID(Req: THorseRequest; Res: THorseResponse);
var HorarioFuncionamento: THorarioFuncionamento;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    HorarioFuncionamento := THorarioFuncionamento.Create(TDatabase.Connection);
    HorarioFuncionamento.CriaTabela;
    HorarioFuncionamento.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(HorarioFuncionamento.ToJsonObject);
  finally
    HorarioFuncionamento.DisposeOf;
  end;
end;

class procedure THorarioFuncionamentoController.Post(Req: THorseRequest; Res: THorseResponse);
var HorarioFuncionamento: THorarioFuncionamento;
  aJson: TJSONArray;
  aValue: TJSONValue;
begin
	aJson := Req.Body<TJSONArray>;
  for aValue in aJson do
  begin
    HorarioFuncionamento := THorarioFuncionamento.Create(TDatabase.Connection);
    try
      HorarioFuncionamento := HorarioFuncionamento.fromJson<THorarioFuncionamento>(aValue.ToJSON);
      HorarioFuncionamento.SalvaNoBanco(1);    	          
    finally
      HorarioFuncionamento.DisposeOf;
    end;
  end;
  Res.Send<TJSONArray>(aJson);
end;

class procedure THorarioFuncionamentoController.Put(Req: THorseRequest; Res: THorseResponse);
var HorarioFuncionamento: THorarioFuncionamento;
begin
  try
    HorarioFuncionamento := THorarioFuncionamento.Create(TDatabase.Connection).fromJson<THorarioFuncionamento>(Req.Body);
    HorarioFuncionamento.CriaTabela;
    HorarioFuncionamento.SalvaNoBanco(1);
    Res.Send<TJSONObject>(HorarioFuncionamento.ToJsonObject);
  finally
    HorarioFuncionamento.DisposeOf;
  end;
end;

class procedure THorarioFuncionamentoController.Router;
begin
  THorse.Group
        .Prefix('/v1')
        .Route('/horarioFuncionamento')
          .Get(Get)
          .Post(Post)
          .Put(Put)
        .&End
        .Group
        .Prefix('/v1')
        .Route('/horarioFuncionamento/:id')
          .Get(GetForID)
          .Delete(Delete)
        .&End
end;

initialization
    Swagger
	.BasePath('v1')
    .Path('horarioFuncionamento')
      .Tag('HorarioFuncionamento')
      .GET('Lista Todos(as)', 'Lista todos(as) os(as) HorarioFuncionamentos')
        .AddResponse(200, 'Operação bem Sucedida')
          .Schema(THorarioFuncionamento)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .POST('Criar HorarioFuncionamento', 'Cria um(a) novo(a) HorarioFuncionamento')
        .AddParamBody('Dados do(a) HorarioFuncionamento', 'HorarioFuncionamento')
          .Required(True)
          .Schema(THorarioFuncionamento)
          .IsArray(true)
        .&End
        .AddResponse(201, 'Created')
          .Schema(THorarioFuncionamento)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .PUT('Atualiza HorarioFuncionamento', 'Atualiza os dados de um(a) HorarioFuncionamento')
        .AddParamBody('Dados do(a) HorarioFuncionamento', 'HorarioFuncionamento')
          .Required(True)
          .Schema(THorarioFuncionamento)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(THorarioFuncionamento)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('horarioFuncionamento/{id}')
      .Tag('HorarioFuncionamento')
      .GET('Obtem um(a) HorarioFuncionamento')
        .AddParamPath('id', 'Id do(a) HorarioFuncionamento para buscar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Operação bem Sucedida')
          .Schema(THorarioFuncionamento)
        .&End
        .AddResponse(404, 'HorarioFuncionamento não encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
      .DELETE('Apagar um(a) HorarioFuncionamento')
        .AddParamPath('id', 'id do(a) HorarioFuncionamento para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'HorarioFuncionamento não encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
  .&End

end.
