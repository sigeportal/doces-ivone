unit UnitAdicionais.Controller;

interface

uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json;

type
  TAdicionaisController = class
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse);
    class procedure GetCatForID(Req: THorseRequest; Res: THorseResponse);
    class procedure Post(Req: THorseRequest; Res: THorseResponse);
    class procedure Put(Req: THorseRequest; Res: THorseResponse);
    class procedure Delete(Req: THorseRequest; Res: THorseResponse);
    class procedure DeleteLigacao(Req: THorseRequest; Res: THorseResponse);
  end;

implementation

uses
  UnitConnection.Model.Interfaces,
  UnitDatabase,
  UnitFunctions,
  UnitAdicionais.Model,
  UnitConstants,
  UnitTabela.Helpers, UnitCategorias.Model;

          // DELETE
class procedure TAdicionaisController.Delete(Req: THorseRequest;
  Res: THorseResponse);
var
  Adicional: TAdicionais;
  id: Integer;
begin
  try
    id := Req.Params.Items['id'].ToInteger();
    Adicional := TAdicionais.Create(TDatabase.Connection);
    Adicional.Apagar(id);
    Res.Send('').Status(THTTPStatus.NoContent);
  finally
    Adicional.DisposeOf;
  end;
end;

        // DELETE p/ ligação entre adicional e categoria

class procedure TAdicionaisController.DeleteLigacao(Req: THorseRequest;
  Res: THorseResponse);
var
 CatAdi : TCatAdicionais;
  idCat, idAdi, idCod: Integer;
  Query: iQuery;

begin
  Query := TDatabase.Query;
  try
    	if Req.Params.ContainsKey('idCat') and Req.Params.ContainsKey('idAdi') then
    begin
        idCat := Req.Params.Items['idCat'].ToInteger();
        idAdi := Req.Params.Items['idAdi'].ToInteger();

      Query.Clear;
      Query.Add('SELECT CAT_CODIGO FROM CAT_ADICIONAIS WHERE CAT_COD_CAT = :idCat AND CAT_COD_ADI = :idAdi');
      Query.AddParam('idCat', idCat);
      Query.AddParam('idAdi', idAdi);
      Query.Open();

       idcod := Query.DataSet.FieldByName('CAT_CODIGO').AsInteger;
      CatAdi := TCatAdicionais.Create(TDatabase.Connection);
      CatAdi.Apagar(idCod);
      Res.Send('').Status(THTTPStatus.NoContent);
   end;
  finally
    CatAdi.DisposeOf;
  end;
end;

          // GET
class procedure TAdicionaisController.Get(Req: THorseRequest;
  Res: THorseResponse);

var
  Adicional: TAdicionais;
  aJson: TJSONArray;
  Query: iQuery;
  Filtros: TStringList;
  ParamName, ParamValue, QueryParams: string;
  i: Integer;
  Limite, Grupo, Subgrupo: Integer;
  Pagina: Integer;
  Pular: Integer;
  SQLBase: string;
  WhereClause: string;
begin
  aJson := TJSONArray.Create;
  Query := TDatabase.Query;
  Adicional := TAdicionais.Create(TDatabase.Connection);
  Adicional.CriaTabela;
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
      SQLBase := Format('SELECT FIRST %d SKIP %d DISTINCT ADI_CODIGO FROM ADICIONAIS', [Limite, Pular])
    else
      SQLBase := 'SELECT DISTINCT ADI_CODIGO FROM ADICIONAIS';

    // Monta filtros dinâmicos
    for QueryParams in Req.Query.Dictionary.Keys do
    begin
    	ParamName := QueryParams.ToUpper;
      ParamValue := Req.Query.Items[ParamName].Replace('''', '');

      // Ignora parâmetros de controle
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
    Query.Add('ORDER BY ADI_CODIGO');
    Query.Open;

          // Monta JSON de retorno
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      Adicional.BuscaDadosTabela(Query.Dataset.FieldByName('ADI_CODIGO').AsInteger);
      aJson.Add(TJSONObject.ParseJSONValue(Adicional.ToJson) as TJSONObject);
      Query.Dataset.Next;
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    Filtros.Free;
    Adicional.DisposeOf;
  end;
end;
           // GET FOR ID - Categorias

class procedure TAdicionaisController.GetCatForID(Req: THorseRequest;
  Res: THorseResponse);
var
  Query    : iQuery;
  aJson    : TJSONArray;
  CodCategoria : integer;
  CodAdi: Integer;
  CatAdicionais: TCatAdicionais;
  CodCategorias: TCategorias;
  Adicionais: TAdicionais;

begin
  CatAdicionais := TCatAdicionais.Create(TDatabase.Connection);
  CatAdicionais.CriaTabela;
  CatAdicionais.DisposeOf;
  if Req.Params.Count = 0 then
    raise Exception.Create('Parametro id é requerido!');
  Query := TDatabase.Query;
  CodCategoria := Req.Params['id'].ToInteger;
  Query.Clear;
  Query.Add('SELECT CAT_COD_ADI FROM CAT_ADICIONAIS WHERE CAT_COD_CAT = :CAT');
  Query.AddParam('CAT', CodCategoria);
  Query.Open();
  if not Query.DataSet.IsEmpty then
  begin
    aJson := TJSONArray.Create;
    Query.DataSet.First;
    while not Query.DataSet.Eof do
    begin
      CodAdi := Query.DataSet.FieldByName('CAT_COD_ADI').AsInteger;
      Adicionais := TAdicionais.Create(TDatabase.Connection);
      try
        Adicionais.BuscaDadosTabela(CodAdi);
        aJson.AddElement(Adicionais.ToJsonObject);
      finally
        Adicionais.DisposeOf;
      end;
      Query.DataSet.Next;
    end;
    Res.Send<TJSONArray>(aJson);
  end else
    Res.Send<TJSONObject>(TJSONObject.Create.AddPair('message', 'Adicional não encontrado')).Status(THTTPStatus.BadRequest);
end;

          // GET FOR ID  - Adicionais
class procedure TAdicionaisController.GetForID(Req: THorseRequest;
  Res: THorseResponse);
var Adicionais: TAdicionais;
    aJson: TJSONArray;
    id: Integer;
begin
  aJson := TJSONArray.Create;
  id := Req.Params.Items['id'].ToInteger();
  try
    Adicionais := TAdicionais.Create(TDatabase.Connection);
    Adicionais.CriaTabela;
    Adicionais.BuscaDadosTabela(id);
    Res.Send<TJSONObject>(Adicionais.ToJsonObject);
  finally
    Adicionais.DisposeOf;
  end;
end;

          // POST
class procedure TAdicionaisController.Post(Req: THorseRequest;
  Res: THorseResponse);
var
  Adicional: TAdicionais;
  adicionalCategoria: TCatAdicionais;
begin
  try
    Adicional := TAdicionais.Create(TDatabase.Connection)
      .fromJson<TAdicionais>(Req.Body);
    Adicional.CriaTabela;
    if Adicional.jaExiste then       // se já existir retorna true
    begin
      Res.Send<TJSONObject>(
        TJSONObject.Create.AddPair('erro', 'Esse adicional já existe.')
      ).Status(THTTPStatus.BadRequest);
      Exit;
    end;
    if Adicional.Codigo = 0 then
      Adicional.Codigo := GeraCodigo('ADICIONAIS', 'ADI_CODIGO');
    Adicional.SalvaNoBanco(1);
    adicionalCategoria:= TCatAdicionais.Create(TDatabase.Connection);
    adicionalCategoria.Codigo := GeraCodigo('CAT_ADICIONAIS', 'CAT_CODIGO');
    adicionalCategoria.CodigoCat := Adicional.CodigoCategoria; // que foi pego da propriedade auxiliar
    adicionalCategoria.CodigoAdi :=  Adicional.Codigo;  // codigo do adicional

    adicionalCategoria.SalvaNoBanco(1);

    Res.Send<TJSONObject>(Adicional.ToJsonObject);
  finally
    Adicional.DisposeOf;
    adicionalCategoria.DisposeOf;
  end;
end;

          // PUT
class procedure TAdicionaisController.Put(Req: THorseRequest;
  Res: THorseResponse);
var
  Adicional: TAdicionais;
  Query: iQuery;
begin
  try
    Adicional := TAdicionais.Create(TDatabase.Connection)
      .fromJson<TAdicionais>(Req.Body);
    Adicional.CriaTabela;
    //verifica o adicional na tabela
    Adicional.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Adicional.ToJsonObject);
  finally
    Adicional.DisposeOf;
  end;
end;

          // ROUTER
class procedure TAdicionaisController.Router;
begin
  THorse

   .Group
  .Prefix('/v1')
  .Route('/adicionais/categoria/:id')
  .Get(GetCatForID)
    .&End

  .Group
    .Prefix('/v1')
    .Route('adicionais/:idAdi/categorias/:idCat')
    .Delete(DeleteLigacao) //deleta ligação
  .&End

  .Group
   .Prefix('/v1')
     .Route('/adicionais/:id')
       .Get(GetForID)
        .Delete(Delete)
         .&End

  .Group
  .Prefix('/v1')
  .Route('/adicionais')
    .Get(Get)
    .Post(Post)
    .Put(Put)
    .&End

end;

initialization
    Swagger
	.BasePath('v1')
    .Path('adicionais')
      .Tag('Adicional')
      .GET('Lista Todos', 'Lista todos os Adicionais')
        .AddResponse(200, 'Operação bem Sucedida')
          .Schema(TAdicionais)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End

      .POST('Criar Adicional', 'Cria um novo Adicional')
        .AddParamBody('Dados do Adicional', 'Adicional')
          .Required(True)
          .Schema(TAdicionais)
        .&End
        .AddResponse(201, 'Created')
          .Schema(TAdicionais)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End

      .PUT('Atualiza Adicional', 'Atualiza os dados do Adicional')
        .AddParamBody('Dados do Adicional', 'Adicional')
          .Required(True)
          .Schema(TAdicionais)
        .&End
        .AddResponse(200, 'Ok')
          .Schema(TAdicionais)
        .&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End
    .Path('adicionais/{id}')
      .Tag('Adicional')
         .GET ('Busca por ID do adicional', 'Lista adicional')
      .AddParamPath('id', 'id do Adicional')
          .Required(True)
          .Schema(SWAG_INTEGER)
      .&End
      .AddResponse(200, 'Operação bem Sucedida')
        .Schema(TAdicionais)
        .IsArray(True)
      .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
       .DELETE('Apagar um Adicional')
        .AddParamPath('id', 'id do Adicional para deletar')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(404, 'Adicional não encontrado(a)').&End
        .AddResponse(400, 'BadRequest')
          .Schema(TAPIError)
        .&End
        .AddResponse(500).&End
      .&End
    .&End


  .Path('adicionais/categoria/{id}')
    .Tag('Adicional')
      .GET ('Busca por ID da categoria', 'Lista adicional')
      .AddParamPath('id', 'id da categoria')
          .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Operação bem Sucedida')
          .Schema(TAdicionais)
          .IsArray(True)
        .&End
        .AddResponse(400).&End
        .AddResponse(500).&End
      .&End
      .&End
    .Path ('adicionais/{idAdi}/categorias/{idCat}')
    .Tag('Adicional')
      .DELETE('Apaga a relação entre um adicional e uma categoria')
        .AddParamPath('idAdi', 'ID do adicional')
         .Required(True)
          .Schema(SWAG_INTEGER)
        .&End
       .AddParamPath('idCat', 'ID da categoria')
        .Required(True)
         .Schema(SWAG_INTEGER)
       .&End
       .AddResponse(204, 'Vínculo removido')
       .&End
      .AddResponse(404, 'Vínculo não encontrado')
      .&End
    .AddResponse(500, 'Erro interno')
  .&End

            // criar rota para subgrupo, usar get antigo(para devolver todos)
end.


