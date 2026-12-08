unit UnitPedidos.Controller;

interface

uses
	Horse,
	Horse.Commons,
	Horse.GBSwagger,
	Classes,
	SysUtils,
	System.Json,
	UnitPedEst.Model,
  System.Generics.Collections, UnitPedEstAdicionais.Model;

type
	TPedidosController = class
	private
    class function BuscaItens(CodPedido: integer): TList<TPedEst>;    
  public
		class procedure Router;
		class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
		class procedure Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetForIDCliente(Req: THorseRequest; Res: THorseResponse; Next: TProc);
  end;

implementation

{ TPedidosController }

uses
	UnitConnection.Model.Interfaces,
	UnitDatabase,
	UnitFunctions,
	UnitPedidos.Model,
	UnitTabela.Helpers,
	UnitConstants;

class procedure TPedidosController.Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Pedidos: TPedidos;
	id     : Integer;
begin
	try
		id      := Req.Params.Items['id'].ToInteger();
		Pedidos := TPedidos.Create(TDatabase.Connection);
		Pedidos.Apagar(id);
		Res.Send('').Status(THTTPStatus.NoContent);
	finally
		Pedidos.DisposeOf;
	end;
end;

class procedure TPedidosController.Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  Filtros: TStringList;
  SQL: TStringBuilder;
  Limite: Integer;
  Pagina: Integer;
  Pular: Integer;
  ParamName, ParamValue, QueryParams: string;
  aJson, ItensArray: TJSONArray;
  PedidoObj, PedidoJson, ItemObj: TJSONObject;
  LastPedidoID, CurrentPedidoID: Integer;
  AdicionaisArray: TJSONArray;
  PedEstAdicionais: TPedEstAdicionais;
  QueryAdi: iQuery;
begin
  Query := TDatabase.Query;
  Filtros := TStringList.Create;
  SQL := TStringBuilder.Create;
  aJson := TJSONArray.Create;
  PedEstAdicionais := TPedEstAdicionais.Create(TDatabase.Connection);
  PedEstAdicionais.CriaTabela;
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
    
    // Monta SELECT com JOIN e pagina��o
    if Limite > 0 then
      SQL.Append(Format('SELECT FIRST %d SKIP %d P.*, E.* FROM PEDIDOS P ', [Limite, Pular]))
    else
      SQL.Append('SELECT P.*, E.* FROM PEDIDOS P ');
    SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P.PED_CODIGO ');

    // Monta filtros
    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := QueryParams.ToUpper;
      ParamValue := Req.Query.Items[ParamName].Replace('''', '');

      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;

      if not ParamValue.IsEmpty then
        Filtros.Add(Format('P.%s LIKE %s', [ParamName, QuotedStr('%' + ParamValue + '%')]));
    end;

    if Filtros.Count > 0 then
      SQL.Append('WHERE ' + String.Join(' AND ', Filtros.ToStringArray) + ' ');

    SQL.Append('ORDER BY P.PED_CODIGO, E.PE_CODIGO');

    Query.Add(SQL.ToString);
    Query.Open;

    // Agrupa pedidos e itens
    LastPedidoID := -1;
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      CurrentPedidoID := Query.Dataset.FieldByName('PED_CODIGO').AsInteger;

      if CurrentPedidoID <> LastPedidoID then
      begin
        if Assigned(PedidoJson) then
        begin
          PedidoJson.AddPair('itens', ItensArray);
          aJson.Add(PedidoJson);
        end;       
        PedidoJson := TJSONObject.Create;
        ItensArray := TJSONArray.Create;
        PedidoJson.AddPair('codigo', TJSONNumber.Create(CurrentPedidoID));
        PedidoJson.AddPair('cli_nome', Query.Dataset.FieldByName('PED_CLI_NOME').AsString);
        PedidoJson.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VALOR').AsFloat));
        PedidoJson.AddPair('data', LocalToUTC_ISO8601(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('cli', TJSONNumber.Create(Query.Dataset.FieldByName('PED_CLI').AsInteger));
        PedidoJson.AddPair('obs', Query.Dataset.FieldByName('PED_OBS').AsString);
        PedidoJson.AddPair('troco', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TROCO').AsCurrency));
        PedidoJson.AddPair('taxa_entrega', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TAXA_ENTREGA').AsCurrency));
        PedidoJson.AddPair('end_entrega', Query.Dataset.FieldByName('PED_END_ENTREGA').AsString);
        PedidoJson.AddPair('tipo_pgm', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TIPO_PGM').AsInteger));
        PedidoJson.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('tempo_previsto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TEMPO_PREVISTO').AsDateTime));
        PedidoJson.AddPair('cpf_cnpj', Query.Dataset.FieldByName('PED_CPF_CNPJ').AsString);
        PedidoJson.AddPair('estado', Query.Dataset.FieldByName('PED_ESTADO').AsString);
        PedidoJson.AddPair('vlr_pago', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VLR_PAGO').AsCurrency));        

        LastPedidoID := CurrentPedidoID;
      end;

      // Adiciona item se existir
      if not Query.Dataset.FieldByName('PE_CODIGO').IsNull then
      begin      	
        ItemObj := TJSONObject.Create;
        ItemObj.AddPair('codigo', TJSONNumber.Create(Query.Dataset.FieldByName('PE_CODIGO').AsInteger));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('quantidade', TJSONNumber.Create(Query.Dataset.FieldByName('PE_QUANTIDADE').AsFloat));
        ItemObj.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PE_VALOR').AsFloat));
        ItemObj.AddPair('pro', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PRO').AsInteger));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('ped', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PED').AsInteger));
        ItemObj.AddPair('embalagem', Query.Dataset.FieldByName('PE_EMBALAGEM').AsString);
        ItemObj.AddPair('gra', TJSONNumber.Create(Query.Dataset.FieldByName('PE_GRA').AsInteger));
        ItemObj.AddPair('estado', Query.Dataset.FieldByName('PE_ESTADO').AsString);
        ItemObj.AddPair('obs', Query.Dataset.FieldByName('PE_OBS').AsString);
        ItemObj.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PE_HORA').AsDateTime));        
        //adicionais
        QueryAdi := TDatabase.Query;
        QueryAdi.Add('SELECT PEA_CODIGO FROM PED_EST_ADICIONAIS WHERE PEA_PE = :CODIGO');
        QueryAdi.AddParam('CODIGO', Query.Dataset.FieldByName('PE_CODIGO').AsInteger);
        QueryAdi.Open();
        if not QueryAdi.DataSet.IsEmpty then
        begin
          AdicionaisArray := TJSONArray.Create;
          QueryAdi.DataSet.First;
          while not QueryAdi.DataSet.Eof do
          begin
          	PedEstAdicionais.BuscaDadosTabela(QueryAdi.DataSet.FieldByName('PEA_CODIGO').AsInteger);
            AdicionaisArray.AddElement(PedEstAdicionais.ToJsonObject);
            QueryAdi.DataSet.Next;
          end;            
          ItemObj.AddPair('adicionais', AdicionaisArray);
        end;
        ItensArray.Add(ItemObj);
      end;

      Query.Dataset.Next;
    end;

    // Adiciona �ltimo pedido
    if Assigned(PedidoJson) then
    begin
      PedidoJson.AddPair('itens', ItensArray);
      aJson.Add(PedidoJson);
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    Filtros.Free;
    SQL.Free;
    PedEstAdicionais.DisposeOf;
  end;
end;

class function TPedidosController.BuscaItens(CodPedido: integer): TList<TPedEst>;
var
  Query: iQuery;
  Item: TPedEst;
begin
	Result := TList<TPedEst>.Create;
  Query := TDatabase.Query;
  Query.Open('SELECT PE_CODIGO FROM PED_EST WHERE PE_PED = '+CodPedido.ToString);
  Query.DataSet.First;
  while not Query.DataSet.Eof do
  begin
  	Item := TPedEst.Create(TDatabase.Connection);
    Item.BuscaDadosTabela(Query.DataSet.FieldByName('PE_CODIGO').AsInteger);
  	Result.Add(Item);
    Query.DataSet.Next;
  end;  
end;

class procedure TPedidosController.GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Pedidos: TPedidos;
	aJson  : TJSONArray;
	id     : Integer;
begin
	aJson := TJSONArray.Create;
	id    := Req.Params.Items['id'].ToInteger();
	try
		Pedidos := TPedidos.Create(TDatabase.Connection);
		Pedidos.CriaTabela;
		Pedidos.BuscaDadosTabela(id);
		Res.Send<TJSONObject>(Pedidos.ToJsonObject);
	finally
		Pedidos.DisposeOf;
	end;
end;

class procedure TPedidosController.GetForIDCliente(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  Filtros: TStringList;
  SQL: TStringBuilder;
  Total: Integer;
  ParamName, ParamValue, QueryParams: string;
  aJson, ItensArray: TJSONArray;
  PedidoObj, PedidoJson, ItemObj: TJSONObject;
  LastPedidoID, CurrentPedidoID: Integer;
  idCliente: Integer;
  AdicionaisArray: TJSONArray;
  PedEstAdicionais: TPedEstAdicionais;
  QueryAdi: iQuery;
begin
	idCliente := Req.Params.Items['id'].ToInteger;
  Query := TDatabase.Query;
  Filtros := TStringList.Create;
  SQL := TStringBuilder.Create;
  aJson := TJSONArray.Create;
  PedEstAdicionais := TPedEstAdicionais.Create(TDatabase.Connection);
  PedEstAdicionais.CriaTabela;
  try
    // Monta SELECT com JOIN
    SQL.Append('SELECT P.*, E.* FROM PEDIDOS P ');
    SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P.PED_CODIGO ');        
    SQL.Append('WHERE PED_CLI = '+idCliente.ToString);
    SQL.Append('ORDER BY P.PED_CODIGO, E.PE_CODIGO');
    Query.Add(SQL.ToString);
    Query.Open;

    // Agrupa pedidos e itens
    LastPedidoID := -1;
    Query.Dataset.First;
    while not Query.Dataset.Eof do
    begin
      CurrentPedidoID := Query.Dataset.FieldByName('PED_CODIGO').AsInteger;

      if CurrentPedidoID <> LastPedidoID then
      begin
        if Assigned(PedidoJson) then
        begin
          PedidoJson.AddPair('itens', ItensArray);
          aJson.Add(PedidoJson);
        end;       
        PedidoJson := TJSONObject.Create;
        ItensArray := TJSONArray.Create;
        PedidoJson.AddPair('codigo', TJSONNumber.Create(CurrentPedidoID));
        PedidoJson.AddPair('cli_nome', Query.Dataset.FieldByName('PED_CLI_NOME').AsString);
        PedidoJson.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VALOR').AsFloat));
        PedidoJson.AddPair('data', LocalToUTC_ISO8601(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('cli', TJSONNumber.Create(Query.Dataset.FieldByName('PED_CLI').AsInteger));
        PedidoJson.AddPair('obs', Query.Dataset.FieldByName('PED_OBS').AsString);
        PedidoJson.AddPair('troco', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TROCO').AsCurrency));
        PedidoJson.AddPair('taxa_entrega', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TAXA_ENTREGA').AsCurrency));
        PedidoJson.AddPair('end_entrega', Query.Dataset.FieldByName('PED_END_ENTREGA').AsString);
        PedidoJson.AddPair('tipo_pgm', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TIPO_PGM').AsInteger));
        PedidoJson.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('tempo_previsto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TEMPO_PREVISTO').AsDateTime));
        PedidoJson.AddPair('cpf_cnpj', Query.Dataset.FieldByName('PED_CPF_CNPJ').AsString);
        PedidoJson.AddPair('estado', Query.Dataset.FieldByName('PED_ESTADO').AsString);
        PedidoJson.AddPair('vlr_pago', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VLR_PAGO').AsCurrency));        

        LastPedidoID := CurrentPedidoID;
      end;

      // Adiciona item se existir
      if not Query.Dataset.FieldByName('PE_CODIGO').IsNull then
      begin      	
        ItemObj := TJSONObject.Create;
        ItemObj.AddPair('codigo', TJSONNumber.Create(Query.Dataset.FieldByName('PE_CODIGO').AsInteger));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('quantidade', TJSONNumber.Create(Query.Dataset.FieldByName('PE_QUANTIDADE').AsFloat));
        ItemObj.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PE_VALOR').AsFloat));
        ItemObj.AddPair('pro', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PRO').AsInteger));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('ped', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PED').AsInteger));
        ItemObj.AddPair('embalagem', Query.Dataset.FieldByName('PE_EMBALAGEM').AsString);
        ItemObj.AddPair('gra', TJSONNumber.Create(Query.Dataset.FieldByName('PE_GRA').AsInteger));
        ItemObj.AddPair('estado', Query.Dataset.FieldByName('PE_ESTADO').AsString);
        ItemObj.AddPair('obs', Query.Dataset.FieldByName('PE_OBS').AsString);
        ItemObj.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PE_HORA').AsDateTime));        
        //adicionais
        QueryAdi := TDatabase.Query;
        QueryAdi.Add('SELECT PEA_CODIGO FROM PED_EST_ADICIONAIS WHERE PEA_PE = :CODIGO');
        QueryAdi.AddParam('CODIGO', Query.Dataset.FieldByName('PE_CODIGO').AsInteger);
        QueryAdi.Open();
        if not QueryAdi.DataSet.IsEmpty then
        begin
          AdicionaisArray := TJSONArray.Create;
          QueryAdi.DataSet.First;
          while not QueryAdi.DataSet.Eof do
          begin
          	PedEstAdicionais.BuscaDadosTabela(QueryAdi.DataSet.FieldByName('PEA_CODIGO').AsInteger);
            AdicionaisArray.AddElement(PedEstAdicionais.ToJsonObject);
            QueryAdi.DataSet.Next;
          end;
          ItemObj.AddPair('adicionais', AdicionaisArray);
        end;
        ItensArray.Add(ItemObj);
      end;

      Query.Dataset.Next;
    end;

    // Adiciona �ltimo pedido
    if Assigned(PedidoJson) then
    begin
      PedidoJson.AddPair('itens', ItensArray);
      aJson.Add(PedidoJson);
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    Filtros.Free;
    SQL.Free;
    PedEstAdicionais.DisposeOf;
  end;
end;

class procedure TPedidosController.Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Pedidos        : TPedidos;
	PedidosResponse: TPedidosResponse;
	Itens          : TArray<TPedEstResponse>;
	i              : Integer;
	PedEst         : TPedEst;
  PedEstAdi: TPedEstAdicionais;
  a: Integer;
begin
	try
		PedidosResponse := TPedidosResponse.FromJsonString(Req.Body);
		Pedidos         := TPedidos.Create(TDatabase.Connection);
		Pedidos.CriaTabela;
		Pedidos.Codigo := PedidosResponse.Codigo;
		if Pedidos.Codigo = 0 then
			Pedidos.Codigo       := GeraCodigo('PEDIDOS', 'PED_CODIGO');
		Pedidos.Data           := Date;
		Pedidos.Cli            := PedidosResponse.Cli;
		Pedidos.Valor          := PedidosResponse.Valor;
		Pedidos.Obs            := PedidosResponse.Obs;
		Pedidos.Troco          := PedidosResponse.Troco;
		Pedidos.Taxa_entrega   := PedidosResponse.Taxa_entrega;
		Pedidos.Cli_nome       := PedidosResponse.Cli_nome;
		Pedidos.End_entrega    := PedidosResponse.End_entrega;
		Pedidos.Tipo_pgm       := PedidosResponse.Tipo_pgm;
		Pedidos.Hora           := Now;
		Pedidos.Tempo_previsto := PedidosResponse.Tempo_previsto;
		Pedidos.Cpf_cnpj       := PedidosResponse.Cpf_cnpj;
		Pedidos.Estado         := PedidosResponse.Estado;
		Pedidos.Vlr_pago       := PedidosResponse.Vlr_pago;
		// itens
		if Length(PedidosResponse.Itens) > 0 then
		begin
			Itens := TArray<TPedEstResponse>(PedidosResponse.Itens);
			for i := Low(Itens) to High(Itens) do
			begin
				PedEst := TPedEst.Create(TDatabase.Connection);
        try
          PedEst.CriaTabela;
          PedEst.Codigo     := Itens[i].Codigo;
          if PedEst.Codigo = 0 then
            PedEst.Codigo   := GeraCodigo('PED_EST', 'PE_CODIGO');
          PedEst.Quantidade := Itens[i].Quantidade;
          PedEst.Pro        := Itens[i].Pro;
          PedEst.Valor      := Itens[i].Valor;
          PedEst.Nome       := Itens[i].Nome;
          PedEst.Ped        := Pedidos.Codigo;
          PedEst.Embalagem  := Itens[i].Embalagem;
          PedEst.Gra        := Itens[i].Gra;
          PedEst.Estado     := Itens[i].Estado;
          PedEst.Obs        := Itens[i].Obs;
          PedEst.Hora       := Now;
          PedEst.SalvaNoBanco();
          //salva os adicionais
          if Length(Itens[i].Adicionais) > 0 then
          begin  
            for a := Low(Itens[i].Adicionais) to High(Itens[i].Adicionais) do
            begin        
              PedEstAdi := TPedEstAdicionais.Create(TDatabase.Connection);
              PedEstAdi.CriaTabela;
              try              
                PedEstAdi.Codigo     := PedEstAdi.GeraCodigo('PEA_CODIGO');
								PedEstAdi.CodPedEst  := PedEst.Codigo;
								PedEstAdi.CodAdi     := Itens[i].Adicionais[a].Codigo;
								PedEstAdi.Quantidade := Itens[i].Adicionais[a].Quantidade;
								PedEstAdi.Valor      := Itens[i].Adicionais[a].Valor;
                PedEstAdi.Nome       := Itens[i].Adicionais[a].Nome; 
								PedEstAdi.SalvaNoBanco();
							finally
								PedEstAdi.DisposeOf;
              end;
            end;            
          end;
        finally
          PedEst.DisposeOf;
        end;
			end;
		end;
		Pedidos.SalvaNoBanco(1);
		Res.Send<TJSONObject>(PedidosResponse.ToJsonObject);
	finally
		Pedidos.DisposeOf;
	end;
end;

class procedure TPedidosController.Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
	Pedidos: TPedidos;
begin
	try
		Pedidos := TPedidos.Create(TDatabase.Connection).fromJson<TPedidos>(Req.Body);
		Pedidos.CriaTabela;
		Pedidos.SalvaNoBanco(1);
		Res.Send<TJSONObject>(Pedidos.ToJsonObject);
	finally
		Pedidos.DisposeOf;
	end;
end;

class procedure TPedidosController.Router;
begin
	THorse
  .Group
  	.Prefix('/v1')
    .Route('/pedidos')
      .Get(Get)
      .Post(Post)
      .Put(Put)
    .&End
  	.Group
    .Prefix('/v1')
    .Route('/pedidos/:id')
      .Get(GetForID)
      .Delete(Delete)
    .&End
  	.Group
    .Prefix('/v1')
    .Route('/pedidos/cliente/:id')
    	.Get(GetForIDCliente)
    .&End;
end;

initialization

Swagger
	.BasePath('v1')
  	.Path('pedidos')
    .Tag('Pedido')
    	.Get('Lista Todos(as)', 'Lista todos(as) os(as) Pedidos')
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TPedidos)
          .IsArray(True)
        .&End.AddResponse(400)
        .&End.AddResponse(500).&End
	    .&End
    	.Post('Criar Pedido', 'Cria um(a) novo(a) Pedido')
      	.AddParamBody('Dados do(a) Pedido', 'Pedido')
        .Required(True)
        	.Schema(TPedidos).&End
        .AddResponse(201, 'Created')
        	.Schema(TPedidos).&End
        .AddResponse(400, 'BadRequest')
        	.Schema(TAPIError).&End
        .AddResponse(500)
        .&End
      .&End
      .Put('Atualiza Pedido', 'Atualiza os dados de um(a) Pedido')
      	.AddParamBody('Dados do(a) Pedido', 'Pedido')
        .Required(True)
        	.Schema(TPedidos).&End
        .AddResponse(200, 'Ok')
        	.Schema(TPedidos).&End
        .AddResponse(400, 'BadRequest')
        	.Schema(TAPIError).&End
        .AddResponse(500).&End
        .&End
      .&End
    .&End
    .BasePath('v1')
    	.Path('pedidos/{id}')
      .Tag('Pedido')
      .Get('Obtem um(a) Pedido')
      	.AddParamPath('id', 'Id do(a) Pedido para buscar')
        	.Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
        	.Schema(TPedidos).&End
        .AddResponse(404, 'Pedido n�o encontrado(a)')
        .&End.AddResponse(400, 'BadRequest')
        	.Schema(TAPIError).&End
        .AddResponse(500)
        .&End
      .&End
      .Delete('Apagar um(a) Pedido')
      .AddParamPath('id', 'id do(a) Pedido para deletar').Required(True)
      	.Schema(SWAG_INTEGER).&End
        .AddResponse(404, 'Pedido n�o encontrado(a)')
        .&End.AddResponse(400, 'BadRequest')
        	.Schema(TAPIError)
          .&End.AddResponse(500)
          .&End
        .&End
      .&End
    .&End
    .BasePath('v1')
    	.Path('pedidos/cliente/{id}')
      .Tag('Pedido')
      .Get('Lista Todos(as)', 'Lista todos(as) os(as) Pedidos por cliente')
      	.AddParamPath('id', 'Id do(a) Pedido para buscar')
        	.Required(True)
          .Schema(SWAG_INTEGER)
        .&End
        .AddResponse(200, 'Opera��o bem Sucedida')
          .Schema(TPedidos)
          .IsArray(True)
        .&End.AddResponse(400)
        .&End.AddResponse(500).&End
	    .&End
    .&End

end.
