unit UnitCategorias.Controller;

interface

uses
	Horse,
	Horse.Commons,
	Horse.GBSwagger,
	Classes,
	SysUtils,
	System.Json;

type
	TCategoriasController = class
	public
		class procedure Router;
		class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure GetProdutosPorCategoria(Req: THorseRequest; Res: THorseResponse);
	end;

implementation

{ TCategoriasController }

uses
	UnitConnection.Model.Interfaces,
	UnitDatabase,
	UnitFunctions,
	UnitCategorias.Model,
	UnitTabela.Helpers,
	UnitConstants,
	UnitProdutos.Model,
	System.Generics.Collections, UnitPdvSchema.Service;

class procedure TCategoriasController.Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Categorias: TCategorias;
	id        : Integer;
begin
	try
		id         := Req.Params.Items['id'].ToInteger();
		Categorias := TCategorias.Create(TDatabase.Connection);
		Categorias.Apagar(id);
		Res.Send('').Status(THTTPStatus.NoContent);
	finally
		Categorias.DisposeOf;
	end;
end;

class procedure TCategoriasController.Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Categorias: TCategorias;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros, ValoresFiltro: TStringList;
  ParamName, ParamValue, QueryParams: string;
  Idx, Total: Integer;
  SQLBase, WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  Categorias := TCategorias.Create(TDatabase.Connection);
  Categorias.CriaTabela;
  Filtros := TStringList.Create;
  ValoresFiltro := TStringList.Create;
  try
    if Req.Query.ContainsKey('total') then
    begin
      Total := StrToIntDef(Req.Query.Items['total'], 0);
      if Total > 0 then
        SQLBase := Format('SELECT FIRST %d DISTINCT CAT_CODIGO FROM CATEGORIAS', [Total])
      else
        SQLBase := 'SELECT DISTINCT CAT_CODIGO FROM CATEGORIAS';
    end
    else
      SQLBase := 'SELECT DISTINCT CAT_CODIGO FROM CATEGORIAS';

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);
      if ParamName = 'TOTAL' then
        Continue;
      if not TPdvSchemaService.IsAllowedColumn(ParamName, ['CAT_CODIGO', 'CAT_NOME']) then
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
    Query.Add('ORDER BY CAT_CODIGO');
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);
    Query.Open;

    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      Categorias.BuscaDadosTabela(Query.Dataset.FieldByName('CAT_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(Categorias.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
    Filtros.Free;
    Categorias.DisposeOf;
  end;
end;

class procedure TCategoriasController.GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Categorias: TCategorias;
	aJson     : TJSONArray;
	id        : Integer;
begin
	aJson := TJSONArray.Create;
	id    := Req.Params.Items['id'].ToInteger();
	try
		Categorias := TCategorias.Create(TDatabase.Connection);
		Categorias.CriaTabela;
		Categorias.BuscaDadosTabela(id);
		Res.Send<TJSONObject>(Categorias.ToJsonObject);
	finally
		Categorias.DisposeOf;
	end;
end;

class procedure TCategoriasController.Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Categorias: TCategorias;
begin
	try
		Categorias := TCategorias.Create(TDatabase.Connection).fromJson<TCategorias>(Req.Body);
		Categorias.CriaTabela;
		if Categorias.Codigo = 0 then
			Categorias.Codigo := GeraCodigo('CATEGORIAS', 'CAT_CODIGO');
		Categorias.SalvaNoBanco(1);
		Res.Send<TJSONObject>(Categorias.ToJsonObject);
	finally
		Categorias.DisposeOf;
	end;
end;

class procedure TCategoriasController.Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Categorias: TCategorias;
begin
	try
		Categorias := TCategorias.Create(TDatabase.Connection).fromJson<TCategorias>(Req.Body);
		Categorias.CriaTabela;
		Categorias.SalvaNoBanco(1);
		Res.Send<TJSONObject>(Categorias.ToJsonObject);
	finally
		Categorias.DisposeOf;
	end;
end;

class procedure TCategoriasController.GetProdutosPorCategoria(Req: THorseRequest; Res: THorseResponse);
var
	Produto      : TProdutos;
	Query        : iQuery;
	ListaProdutos: TJSONArray;
	CodCategoria : Integer;
	Limite       : Integer;
	Pagina       : Integer;
	Pular        : Integer;
	SQL          : string;
begin
	if not Req.Params.ContainsKey('id') then
		raise Exception.Create('Id da categoria n�o informado!');
	CodCategoria  := Req.Params.Items['id'].ToInteger();
	ListaProdutos := TJSONArray.Create;
	Query         := TDatabase.Query;
	
	// Obt�m par�metros de pagina��o (page e limit)
	Limite := 10; // Valor padr�o
	Pagina := 1;  // Valor padr�o (primeira p�gina)
	
	if Req.Query.ContainsKey('limit') then
		Limite := Req.Query.Items['limit'].ToInteger();
	if Req.Query.ContainsKey('page') then
		Pagina := Req.Query.Items['page'].ToInteger();
	
	// Calcula o SKIP baseado na p�gina e limite
	// F�rmula: SKIP = (Pagina - 1) * Limite
	if Pagina < 1 then
		Pagina := 1;
	Pular := (Pagina - 1) * Limite;
	
	// Monta SQL com pagina��o usando FIRST e SKIP do Firebird
	Query.Clear;
	if Limite > 0 then
		SQL := Format('SELECT FIRST %d SKIP %d PRO_CODIGO FROM PRODUTOS WHERE PRO_CAT = :CATEGORIA ORDER BY PRO_CODIGO', [Limite, Pular])
	else
		SQL := 'SELECT PRO_CODIGO FROM PRODUTOS WHERE PRO_CAT = :CATEGORIA ORDER BY PRO_CODIGO';
	
	Query.Add(SQL);
	Query.AddParam('CATEGORIA', CodCategoria);
	Query.Open();
	Query.Dataset.First;
	while not Query.Dataset.Eof do
	begin
		Produto := TProdutos.Create(TDatabase.Connection);
		Produto.BuscaDadosTabela(Query.Dataset.FieldByName('PRO_CODIGO').AsInteger);
		ListaProdutos.Add(Produto.ToJsonObject);
		Query.Dataset.Next;
	end;
	Res.Send<TJSONArray>(ListaProdutos);
end;

class procedure TCategoriasController.Router;
begin
	THorse
  .Group
    .Prefix('/v1')
    .Route('/categorias')
    .Get(Get)
    .Post(Post)
    .Put(Put)
  .&End

  .Group
    .Prefix('/v1')
    .Route('/categorias/:id')
    .Get(GetForID)
    .Delete(Delete)
  .&End

  .Group
    .Prefix('/v1')
    .Route('/categorias/produtos/:id')
    .Get(GetProdutosPorCategoria)
  .&End
end;

initialization

  Swagger
    .BasePath('v1')
      .Path('categorias')
        .Tag('Categoria')
      .Get('Lista Todos(as)', 'Lista todos(as) os(as) Categorias')
         .AddResponse(200, 'Opera��o bem Sucedida')
            .Schema(TCategorias)
            .IsArray(True)
          .&End
            .AddResponse(400)
              .&End
            .AddResponse(500)
              .&End
        .&End
      .Post('Criar Categoria', 'Cria um(a) novo(a) Categoria')
        .AddParamBody('Dados do(a) Categoria', 'Categoria')
          .Required(True)
          .Schema(TCategorias)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TCategorias)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500)
        .&End
    .&End
    .Put('Atualiza Categoria', 'Atualiza os dados de um(a) Categoria')
      .AddParamBody('Dados do(a) Categoria', 'Categoria')
        .Required(True)
        .Schema(TCategorias)
      .&End
        .AddResponse(200, 'Ok')
          .Schema(TCategorias)
      .&End
        .AddResponse(400, 'BadRequest')
           .Schema(TAPIError)
	      .&End
        .AddResponse(500)
        .&End
      .&End
    .&End
  .&End
  .BasePath('v1')
    .Path('categorias/{id}')
      .Tag('Categoria')
    .Get('Obtem um(a) Categoria')
        .AddParamPath('id', 'Id do(a) Categoria para buscar')
            .Required(True)
            .Schema(SWAG_INTEGER)
          .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TCategorias)
          .&End
        .AddResponse(404, 'Categoria n�o encontrado(a)')
          .&End
        .AddResponse(400, 'BadRequest')
            .Schema(TAPIError)
          .&End
        .AddResponse(500)
        .&End
      .&End
    .Delete('Apagar um(a) Categoria')
        .AddParamPath('id', 'id do(a) Categoria para deletar')
          .Required(True)
            .Schema(SWAG_INTEGER)
          .&End
        .AddResponse(404, 'Categoria n�o encontrado(a)')
          .&End
       .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
       .AddResponse(500)
        .&End
        .&End
      .&End
    .&End
  .BasePath('v1')
    .Path('categorias/produtos/{id}')
      .Tag('Categoria')
	  .Get('Obtem os produtos de um(a) Categoria')
        .AddParamPath('id', 'Id do(a) Categoria para buscar')
          .Required(True)
            .Schema(SWAG_INTEGER)
        .&End
          .AddResponse(200, 'Opera��o bem Sucedida')
              .Schema(TCategorias)
          .&End
            .AddResponse(404, 'Categoria n�o encontrado(a)')
              .&End
              .AddResponse(400, 'BadRequest')
                  .Schema(TAPIError)
                .&End
              .AddResponse(500)
                .&End
          .&End
      .&End
  .&End

end.
