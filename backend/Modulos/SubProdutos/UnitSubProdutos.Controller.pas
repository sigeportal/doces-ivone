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
  UnitTabela.Helpers;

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
  SubProdutos := TSubProdutos.Create(TDatabase.Connection);
  SubProdutos.CriaTabela;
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
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT SUB_CODIGO FROM SUBPRODUTOS', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT SUB_CODIGO FROM SUBPRODUTOS';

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
    Query.Add('ORDER BY SUB_CODIGO');
    Query.Open;

    // Monta JSON de retorno
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      SubProdutos.BuscaDadosTabela(Query.Dataset.FieldByName('SUB_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(SubProdutos.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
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
