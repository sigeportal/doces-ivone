unit UnitPedidos.Controller;

interface

uses
  Horse,
  Horse.Commons,
  Horse.GBSwagger,
  Classes,
  SysUtils,
  System.Json,
  System.Math,
  UnitPedEst.Model,
  System.Generics.Collections,
  UnitPedEstAdicionais.Model;

type
  TPedidosController = class
  private
    class function BuscaItens(CodPedido: integer): TList<TPedEst>;
    class function BuscaPagamentosJson(CodPedido: integer): TJSONArray;
    class function ParseJsonObjectSafe(const Body: string): TJSONObject;
    class function GetJsonStr(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: string = ''): string;
    class function GetJsonFloat(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Double = 0): Double;
    class function GetJsonInt(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Integer = 0): Integer;
    class function GetJsonArrayCI(Obj: TJSONObject; const Key1, Key2: string): TJSONArray;
  public
    class procedure Router;
    class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetForID(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure Cancelar(Req: THorseRequest; Res: THorseResponse; Next: TProc);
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
  UnitConstants,
  UnitValidaTokenJWT.Middleware,
  UnitPdvSchema.Service;

class function TPedidosController.ParseJsonObjectSafe(const Body: string): TJSONObject;
var
  Val: TJSONValue;
begin
  Result := nil;
  if Body.Trim.IsEmpty then
    Exit;
  Val := TJSONObject.ParseJSONValue(Body);
  if Val is TJSONObject then
    Result := TJSONObject(Val)
  else
    Val.Free;
end;

class function TPedidosController.GetJsonStr(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: string): string;
var
  Val: TJSONValue;
begin
  Result := DefaultVal;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if (Val <> nil) and (not (Val is TJSONNull)) then
    Result := Val.Value;
end;

class function TPedidosController.GetJsonFloat(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Double): Double;
var
  Val: TJSONValue;
begin
  Result := DefaultVal;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if Val is TJSONNumber then
    Result := TJSONNumber(Val).AsDouble
  else if (Val <> nil) and (not (Val is TJSONNull)) then
    Result := StrToFloatDef(Val.Value.Replace(',', '.'), DefaultVal, TFormatSettings.Invariant);
end;

class function TPedidosController.GetJsonInt(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Integer): Integer;
var
  Val: TJSONValue;
begin
  Result := DefaultVal;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if Val is TJSONNumber then
    Result := TJSONNumber(Val).AsInt
  else if (Val <> nil) and (not (Val is TJSONNull)) then
    Result := StrToIntDef(Val.Value, DefaultVal);
end;

class function TPedidosController.GetJsonArrayCI(Obj: TJSONObject; const Key1, Key2: string): TJSONArray;
var
  Val: TJSONValue;
begin
  Result := nil;
  if Obj = nil then Exit;
  Val := Obj.GetValue(Key1);
  if (Val = nil) and (not Key2.IsEmpty) then
    Val := Obj.GetValue(Key2);
  if Val is TJSONArray then
    Result := TJSONArray(Val);
end;

class function TPedidosController.BuscaPagamentosJson(CodPedido: integer): TJSONArray;
var
  QueryPag: iQuery;
  PagObj: TJSONObject;
begin
  Result := TJSONArray.Create;
  QueryPag := TDatabase.Query;
  QueryPag.Clear;
  QueryPag.Add('SELECT PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO');
  QueryPag.Add('FROM PED_PAGAMENTOS WHERE PP_PED = :PED ORDER BY PP_CODIGO');
  QueryPag.AddParam('PED', CodPedido);
  QueryPag.Open();
  QueryPag.DataSet.First;
  while not QueryPag.DataSet.Eof do
  begin
    PagObj := TJSONObject.Create;
    PagObj.AddPair('codigo', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_CODIGO').AsInteger));
    PagObj.AddPair('ped', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_PED').AsInteger));
    PagObj.AddPair('tipo_pgm', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TIPO_PGM').AsInteger));
    PagObj.AddPair('valor', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_VALOR').AsFloat));
    PagObj.AddPair('troco', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TROCO').AsFloat));
    Result.AddElement(PagObj);
    QueryPag.DataSet.Next;
  end;
end;

class procedure TPedidosController.Delete(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Pedidos: TPedidos;
  id: Integer;
  Query: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  Pedidos := nil;
  try
    id := Req.Params.Items['id'].ToInteger();

    Query := TDatabase.Query;
    Query.Clear;
    Query.Add('DELETE FROM PED_EST_ADICIONAIS WHERE PEA_PE IN (SELECT PE_CODIGO FROM PED_EST WHERE PE_PED = :ID)');
    Query.AddParam('ID', id);
    Query.ExecSQL;

    Query.Clear;
    Query.Add('DELETE FROM PED_EST WHERE PE_PED = :ID');
    Query.AddParam('ID', id);
    Query.ExecSQL;

    Query.Clear;
    Query.Add('DELETE FROM PED_PAGAMENTOS WHERE PP_PED = :ID');
    Query.AddParam('ID', id);
    Query.ExecSQL;

    Pedidos := TPedidos.Create(TDatabase.Connection);
    try
      Pedidos.Apagar(id);
    except
      // Ignora se registro principal em PEDIDOS ja havia sido removido
    end;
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
  PedidoJson, ItemObj: TJSONObject;
  LastPedidoID, CurrentPedidoID: Integer;
  AdicionaisArray: TJSONArray;
  PedEstAdicionais: TPedEstAdicionais;
  QueryAdi: iQuery;
  DataIni, DataFim: TDateTime;
  HasDataIni, HasDataFim: Boolean;
  IncluirAbertos: Boolean;
  OrigemFiltro, OrigemVal, PagoVal: string;
  VlrPagoVal: Double;
  ValoresFiltro: TStringList;
  Idx: Integer;
begin
  TPdvSchemaService.GarantirEstrutura;
  Query := TDatabase.Query;
  Filtros := TStringList.Create;
  ValoresFiltro := TStringList.Create;
  SQL := TStringBuilder.Create;
  aJson := TJSONArray.Create;
  PedEstAdicionais := TPedEstAdicionais.Create(TDatabase.Connection);
  PedEstAdicionais.CriaTabela;
  PedidoJson := nil;
  ItensArray := nil;
  HasDataIni := False;
  HasDataFim := False;
  DataIni := 0;
  DataFim := 0;
  IncluirAbertos := False;
  OrigemFiltro := '';
  try
    Limite := 10;
    Pagina := 1;

    if Req.Query.ContainsKey('limit') then
      Limite := StrToIntDef(Req.Query.Items['limit'], 10)
    else if Req.Query.ContainsKey('data_inicio') or Req.Query.ContainsKey('data_fim') or Req.Query.ContainsKey('origem') then
      Limite := 0;

    if Req.Query.ContainsKey('page') then
      Pagina := StrToIntDef(Req.Query.Items['page'], 1);

    if Pagina < 1 then
      Pagina := 1;
    Pular := (Pagina - 1) * Limite;

    if Limite > 0 then
      SQL.Append(Format('SELECT FIRST %d SKIP %d P.*, E.* FROM PEDIDOS P ', [Limite, Pular]))
    else
      SQL.Append('SELECT P.*, E.* FROM PEDIDOS P ');
    SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P.PED_CODIGO AND COALESCE(E.PE_ESTADO, ''A'') <> ''E'' ');

    for QueryParams in Req.Query.Dictionary.Keys do
    begin
      ParamName := Trim(QueryParams).ToUpper;
      ParamValue := Trim(Req.Query.Items[QueryParams]);

      if (ParamName = 'LIMIT') or (ParamName = 'PAGE') then
        Continue;

      if ParamName = 'DATA_INICIO' then
      begin
        if (not ParamValue.IsEmpty) and TPdvSchemaService.ParseIsoDate(ParamValue, DataIni) then
        begin
          HasDataIni := True;
          Filtros.Add('P.PED_DATA >= :DATA_INICIO');
        end;
        Continue;
      end;

      if ParamName = 'DATA_FIM' then
      begin
        if (not ParamValue.IsEmpty) and TPdvSchemaService.ParseIsoDate(ParamValue, DataFim) then
        begin
          HasDataFim := True;
          Filtros.Add('P.PED_DATA <= :DATA_FIM');
        end;
        Continue;
      end;

      if ParamName = 'ORIGEM' then
      begin
        OrigemFiltro := ParamValue.Trim.ToUpper;
        if not OrigemFiltro.IsEmpty then
        begin
          if OrigemFiltro = 'SITE' then
            Filtros.Add('(UPPER(COALESCE(P.PED_ORIGEM, '''')) = ''SITE'' OR COALESCE(TRIM(P.PED_ORIGEM), '''') = '''')')
          else
            Filtros.Add('UPPER(COALESCE(P.PED_ORIGEM, '''')) = :ORIGEM');
        end;
        Continue;
      end;

      if ParamName = 'INCLUIR_ABERTOS' then
      begin
        IncluirAbertos := (ParamValue.Trim.ToLower = 'true') or (ParamValue.Trim = '1');
        Continue;
      end;

      if not TPdvSchemaService.IsAllowedColumn(
        ParamName,
        ['PED_CODIGO', 'PED_DATA', 'PED_CLI', 'PED_VALOR', 'PED_OBS', 'PED_TROCO',
         'PED_TAXA_ENTREGA', 'PED_CLI_NOME', 'PED_END_ENTREGA', 'PED_TIPO_PGM',
         'PED_ESTADO', 'PED_VLR_PAGO', 'PED_CPF_CNPJ', 'PED_MESA', 'PED_ORIGEM',
         'PED_STATUS_FICHA', 'PED_DESCONTO', 'PED_PAGO']
      ) then
        Continue;

      if not ParamValue.IsEmpty then
      begin
        Idx := ValoresFiltro.Count;
        ValoresFiltro.Add('%' + ParamValue + '%');
        Filtros.Add(Format('P.%s LIKE :FLT_%d', [ParamName, Idx]));
      end;
    end;

    if not IncluirAbertos then
      Filtros.Add('COALESCE(P.PED_STATUS_FICHA, '''') <> ''A''');

    if Filtros.Count > 0 then
      SQL.Append('WHERE ' + String.Join(' AND ', Filtros.ToStringArray) + ' ');

    SQL.Append('ORDER BY P.PED_CODIGO DESC, E.PE_CODIGO ASC');

    Query.Clear;
    Query.Add(SQL.ToString);
    if HasDataIni then
      Query.AddParam('DATA_INICIO', DataIni);
    if HasDataFim then
      Query.AddParam('DATA_FIM', DataFim);
    if (not OrigemFiltro.IsEmpty) and (OrigemFiltro <> 'SITE') then
      Query.AddParam('ORIGEM', OrigemFiltro);
    for Idx := 0 to ValoresFiltro.Count - 1 do
      Query.AddParam('FLT_' + IntToStr(Idx), ValoresFiltro[Idx]);

    Query.Open;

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

        OrigemVal := Query.Dataset.FieldByName('PED_ORIGEM').AsString.Trim;
        if OrigemVal.IsEmpty then
          OrigemVal := 'SITE';

        VlrPagoVal := Query.Dataset.FieldByName('PED_VLR_PAGO').AsCurrency;
        PagoVal := Query.Dataset.FieldByName('PED_PAGO').AsString.Trim.ToUpper;
        if PagoVal.IsEmpty then
        begin
          if VlrPagoVal > 0 then
            PagoVal := 'S'
          else
            PagoVal := 'N';
        end;

        PedidoJson.AddPair('codigo', TJSONNumber.Create(CurrentPedidoID));
        PedidoJson.AddPair('cli_nome', Query.Dataset.FieldByName('PED_CLI_NOME').AsString);
        PedidoJson.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PED_VALOR').AsFloat));
        PedidoJson.AddPair('data', LocalToUTC_ISO8601(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('data_iso', TPdvSchemaService.DateToIsoStr(Query.Dataset.FieldByName('PED_DATA').AsDateTime));
        PedidoJson.AddPair('cli', TJSONNumber.Create(Query.Dataset.FieldByName('PED_CLI').AsInteger));
        PedidoJson.AddPair('obs', Query.Dataset.FieldByName('PED_OBS').AsString);
        PedidoJson.AddPair('troco', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TROCO').AsCurrency));
        PedidoJson.AddPair('taxa_entrega', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TAXA_ENTREGA').AsCurrency));
        PedidoJson.AddPair('end_entrega', Query.Dataset.FieldByName('PED_END_ENTREGA').AsString);
        PedidoJson.AddPair('tipo_pgm', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TIPO_PGM').AsInteger));
        PedidoJson.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('hora_str', TPdvSchemaService.TimeToStrSafe(Query.Dataset.FieldByName('PED_HORA').AsDateTime));
        PedidoJson.AddPair('tempo_previsto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_TEMPO_PREVISTO').AsDateTime));
        PedidoJson.AddPair('cpf_cnpj', Query.Dataset.FieldByName('PED_CPF_CNPJ').AsString);
        PedidoJson.AddPair('estado', Query.Dataset.FieldByName('PED_ESTADO').AsString);
        PedidoJson.AddPair('vlr_pago', TJSONNumber.Create(VlrPagoVal));
        PedidoJson.AddPair('mesa', TJSONNumber.Create(Query.Dataset.FieldByName('PED_MESA').AsInteger));
        PedidoJson.AddPair('origem', OrigemVal);
        PedidoJson.AddPair('status_ficha', Query.Dataset.FieldByName('PED_STATUS_FICHA').AsString.Trim);
        PedidoJson.AddPair('desconto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_DESCONTO').AsCurrency));
        PedidoJson.AddPair('pago', PagoVal);
        PedidoJson.AddPair('pagamentos', BuscaPagamentosJson(CurrentPedidoID));

        LastPedidoID := CurrentPedidoID;
      end;

      if not Query.Dataset.FieldByName('PE_CODIGO').IsNull then
      begin
        ItemObj := TJSONObject.Create;
        ItemObj.AddPair('codigo', TJSONNumber.Create(Query.Dataset.FieldByName('PE_CODIGO').AsInteger));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('quantidade', TJSONNumber.Create(Query.Dataset.FieldByName('PE_QUANTIDADE').AsFloat));
        ItemObj.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PE_VALOR').AsFloat));
        ItemObj.AddPair('pro', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PRO').AsInteger));
        ItemObj.AddPair('ped', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PED').AsInteger));
        ItemObj.AddPair('embalagem', Query.Dataset.FieldByName('PE_EMBALAGEM').AsString);
        ItemObj.AddPair('gra', TJSONNumber.Create(Query.Dataset.FieldByName('PE_GRA').AsInteger));
        ItemObj.AddPair('estado', Query.Dataset.FieldByName('PE_ESTADO').AsString);
        ItemObj.AddPair('obs', Query.Dataset.FieldByName('PE_OBS').AsString);
        ItemObj.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PE_HORA').AsDateTime));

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

    if Assigned(PedidoJson) then
    begin
      PedidoJson.AddPair('itens', ItensArray);
      aJson.Add(PedidoJson);
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    ValoresFiltro.Free;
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
  Query.Open('SELECT PE_CODIGO FROM PED_EST WHERE PE_PED = ' + CodPedido.ToString + ' AND COALESCE(PE_ESTADO, ''A'') <> ''E''');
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
  id: Integer;
  ResObj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  id := Req.Params.Items['id'].ToInteger();
  Pedidos := nil;
  try
    Pedidos := TPedidos.Create(TDatabase.Connection);
    Pedidos.CriaTabela;
    Pedidos.BuscaDadosTabela(id);
    ResObj := Pedidos.ToJsonObject;
    ResObj.AddPair('pagamentos', BuscaPagamentosJson(id));
    Res.Send<TJSONObject>(ResObj);
  finally
    Pedidos.DisposeOf;
  end;
end;

class procedure TPedidosController.GetForIDCliente(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  SQL: TStringBuilder;
  aJson, ItensArray: TJSONArray;
  PedidoJson, ItemObj: TJSONObject;
  LastPedidoID, CurrentPedidoID: Integer;
  idCliente: Integer;
  AdicionaisArray: TJSONArray;
  PedEstAdicionais: TPedEstAdicionais;
  QueryAdi: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  idCliente := Req.Params.Items['id'].ToInteger;
  Query := TDatabase.Query;
  SQL := TStringBuilder.Create;
  aJson := TJSONArray.Create;
  PedEstAdicionais := TPedEstAdicionais.Create(TDatabase.Connection);
  PedEstAdicionais.CriaTabela;
  PedidoJson := nil;
  ItensArray := nil;
  try
    SQL.Append('SELECT P.*, E.* FROM PEDIDOS P ');
    SQL.Append('LEFT JOIN PED_EST E ON E.PE_PED = P.PED_CODIGO AND COALESCE(E.PE_ESTADO, ''A'') <> ''E'' ');
    SQL.Append('WHERE P.PED_CLI = ' + idCliente.ToString + ' ');
    SQL.Append('ORDER BY P.PED_CODIGO DESC, E.PE_CODIGO ASC');
    Query.Add(SQL.ToString);
    Query.Open;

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
        PedidoJson.AddPair('desconto', TJSONNumber.Create(Query.Dataset.FieldByName('PED_DESCONTO').AsCurrency));
        PedidoJson.AddPair('origem', Query.Dataset.FieldByName('PED_ORIGEM').AsString);
        PedidoJson.AddPair('pago', Query.Dataset.FieldByName('PED_PAGO').AsString.Trim);

        LastPedidoID := CurrentPedidoID;
      end;

      if not Query.Dataset.FieldByName('PE_CODIGO').IsNull then
      begin
        ItemObj := TJSONObject.Create;
        ItemObj.AddPair('codigo', TJSONNumber.Create(Query.Dataset.FieldByName('PE_CODIGO').AsInteger));
        ItemObj.AddPair('nome', Query.Dataset.FieldByName('PE_NOME').AsString);
        ItemObj.AddPair('quantidade', TJSONNumber.Create(Query.Dataset.FieldByName('PE_QUANTIDADE').AsFloat));
        ItemObj.AddPair('valor', TJSONNumber.Create(Query.Dataset.FieldByName('PE_VALOR').AsFloat));
        ItemObj.AddPair('pro', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PRO').AsInteger));
        ItemObj.AddPair('ped', TJSONNumber.Create(Query.Dataset.FieldByName('PE_PED').AsInteger));
        ItemObj.AddPair('embalagem', Query.Dataset.FieldByName('PE_EMBALAGEM').AsString);
        ItemObj.AddPair('gra', TJSONNumber.Create(Query.Dataset.FieldByName('PE_GRA').AsInteger));
        ItemObj.AddPair('estado', Query.Dataset.FieldByName('PE_ESTADO').AsString);
        ItemObj.AddPair('obs', Query.Dataset.FieldByName('PE_OBS').AsString);
        ItemObj.AddPair('hora', TJSONNumber.Create(Query.Dataset.FieldByName('PE_HORA').AsDateTime));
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

    if Assigned(PedidoJson) then
    begin
      PedidoJson.AddPair('itens', ItensArray);
      aJson.Add(PedidoJson);
    end;

    Res.Send<TJSONArray>(aJson);
  finally
    SQL.Free;
    PedEstAdicionais.DisposeOf;
  end;
end;

class procedure TPedidosController.Post(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Pedidos: TPedidos;
  PedidosResponse: TPedidosResponse;
  Itens: TArray<TPedEstResponse>;
  i, a, p: Integer;
  PedEst: TPedEst;
  PedEstAdi: TPedEstAdicionais;
  BodyJson: TJSONObject;
  PagArr: TJSONArray;
  PagObj: TJSONObject;
  QueryPag, QueryCheck: iQuery;
  OrigemStr, PagoStr, StatusFichaStr, ProNome, AdiNome: string;
  DescontoVal, SomaPagValor, SomaPagTroco, TotalLiquido: Double;
  SubtotalCalculado, PrecoUnitario, ProValor, SubValor, SubPeso, AdiValor: Double;
  QtdAdi, QtdAdiTotal, SomaAdiItem: Double;
  PrimeiroTipoPgm, TipoPgmPag, CodPag, CliIdSessao, ProEstado: Integer;
  EhAdmin: Boolean;
  ResJson: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  EhAdmin := IsAdminSession(Req);
  CliIdSessao := 0;
  if not EhAdmin then
  begin
    CliIdSessao := GetCustomerIdFromSession(Req);
    if CliIdSessao <= 0 then
    begin
      Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Cliente nao autenticado'))
         .Status(THTTPStatus.Forbidden);
      Exit;
    end;
  end;

  Pedidos := nil;
  PedidosResponse := nil;
  BodyJson := nil;
  try
    PedidosResponse := TPedidosResponse.FromJsonString(Req.Body);
    BodyJson := ParseJsonObjectSafe(Req.Body);

    Pedidos := TPedidos.Create(TDatabase.Connection);
    Pedidos.CriaTabela;

    if not EhAdmin then
    begin
      if Length(PedidosResponse.Itens) = 0 then
      begin
        Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Pedido deve conter ao menos um item'))
           .Status(THTTPStatus.BadRequest);
        Exit;
      end;

      SubtotalCalculado := 0;
      Itens := TArray<TPedEstResponse>(PedidosResponse.Itens);
      for i := Low(Itens) to High(Itens) do
      begin
        if Itens[i].Quantidade <= 0 then
        begin
          Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Quantidade invalida'))
             .Status(THTTPStatus.BadRequest);
          Exit;
        end;

        QueryCheck := TDatabase.Query;
        QueryCheck.Clear;
        QueryCheck.Add('SELECT PRO_CODIGO, PRO_NOME, PRO_VALOR, PRO_ESTADO FROM PRODUTOS WHERE PRO_CODIGO = :PRO');
        QueryCheck.AddParam('PRO', Itens[i].Pro);
        QueryCheck.Open;
        if QueryCheck.DataSet.IsEmpty then
        begin
          Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Produto nao encontrado'))
             .Status(THTTPStatus.BadRequest);
          Exit;
        end;

        ProEstado := QueryCheck.DataSet.FieldByName('PRO_ESTADO').AsInteger;
        if ProEstado <> 1 then
        begin
          Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Produto indisponivel'))
             .Status(THTTPStatus.BadRequest);
          Exit;
        end;

        ProNome := QueryCheck.DataSet.FieldByName('PRO_NOME').AsString;
        ProValor := QueryCheck.DataSet.FieldByName('PRO_VALOR').AsFloat;

        if Itens[i].Gra > 0 then
        begin
          QueryCheck.Clear;
          QueryCheck.Add('SELECT SUB_CODIGO, SUB_VALOR, SUB_PESO FROM SUBPRODUTOS WHERE SUB_CODIGO = :SUB AND SUB_COD_PRO = :PRO');
          QueryCheck.AddParam('SUB', Itens[i].Gra);
          QueryCheck.AddParam('PRO', Itens[i].Pro);
          QueryCheck.Open;
          if QueryCheck.DataSet.IsEmpty then
          begin
            Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Opcao de peso/tamanho invalida'))
               .Status(THTTPStatus.BadRequest);
            Exit;
          end;
          SubValor := QueryCheck.DataSet.FieldByName('SUB_VALOR').AsFloat;
          SubPeso := QueryCheck.DataSet.FieldByName('SUB_PESO').AsFloat;
          if (ProValor > 0) and (SubPeso > 0) then
            PrecoUnitario := RoundTo((ProValor * SubPeso) / 1000, -2)
          else
            PrecoUnitario := RoundTo(SubValor, -2);
        end
        else
          PrecoUnitario := RoundTo(ProValor, -2);

        Itens[i].Valor := PrecoUnitario;
        if Trim(Itens[i].Nome).IsEmpty then
          Itens[i].Nome := ProNome;

        SomaAdiItem := 0;
        if Length(Itens[i].Adicionais) > 0 then
        begin
          for a := Low(Itens[i].Adicionais) to High(Itens[i].Adicionais) do
          begin
            QtdAdi := Itens[i].Adicionais[a].Quantidade;
            if QtdAdi <= 0 then
              QtdAdi := 1;

            QueryCheck.Clear;
            QueryCheck.Add('SELECT ADI_CODIGO, ADI_NOME, ADI_VALOR FROM ADICIONAIS WHERE ADI_CODIGO = :ADI');
            QueryCheck.AddParam('ADI', Itens[i].Adicionais[a].Codigo);
            QueryCheck.Open;
            if QueryCheck.DataSet.IsEmpty then
            begin
              Res.Send<TJSONObject>(TJSONObject.Create.AddPair('error', 'Adicional nao encontrado'))
                 .Status(THTTPStatus.BadRequest);
              Exit;
            end;

            AdiNome := QueryCheck.DataSet.FieldByName('ADI_NOME').AsString;
            AdiValor := RoundTo(QueryCheck.DataSet.FieldByName('ADI_VALOR').AsFloat, -2);
            QtdAdiTotal := QtdAdi * Itens[i].Quantidade;

            Itens[i].Adicionais[a].Valor := AdiValor;
            Itens[i].Adicionais[a].Nome := AdiNome;
            Itens[i].Adicionais[a].Quantidade := QtdAdiTotal;

            SomaAdiItem := SomaAdiItem + (AdiValor * QtdAdiTotal);
          end;
        end;

        SubtotalCalculado := SubtotalCalculado +
          RoundTo(PrecoUnitario * Itens[i].Quantidade, -2) +
          RoundTo(SomaAdiItem, -2);
      end;
    end;

    Pedidos.Codigo := PedidosResponse.Codigo;
    if Pedidos.Codigo = 0 then
      Pedidos.Codigo := GeraCodigo('PEDIDOS', 'PED_CODIGO');
    Pedidos.Data := Date;
    Pedidos.Cli := PedidosResponse.Cli;
    Pedidos.Valor := Max(0, PedidosResponse.Valor);
    Pedidos.Obs := Copy(PedidosResponse.Obs, 1, 100);
    Pedidos.Troco := Max(0, PedidosResponse.Troco);
    Pedidos.Taxa_entrega := Max(0, PedidosResponse.Taxa_entrega);
    Pedidos.Cli_nome := PedidosResponse.Cli_nome;
    Pedidos.End_entrega := PedidosResponse.End_entrega;
    Pedidos.Tipo_pgm := PedidosResponse.Tipo_pgm;
    Pedidos.Hora := Now;
    Pedidos.Tempo_previsto := PedidosResponse.Tempo_previsto;
    Pedidos.Cpf_cnpj := PedidosResponse.Cpf_cnpj;
    Pedidos.Estado := PedidosResponse.Estado;
    Pedidos.Vlr_pago := Max(0, PedidosResponse.Vlr_pago);

    // Novos campos PDV (lidos do DTO ou fallback do JSON bruto)
    Pedidos.Mesa := GetJsonInt(BodyJson, 'mesa', 'Mesa', PedidosResponse.Mesa);
    OrigemStr := GetJsonStr(BodyJson, 'origem', 'Origem', PedidosResponse.Origem).Trim.ToUpper;
    if OrigemStr.IsEmpty then
      OrigemStr := 'SITE';
    Pedidos.Origem := OrigemStr;

    StatusFichaStr := GetJsonStr(BodyJson, 'status_ficha', 'Status_ficha', PedidosResponse.Status_ficha).Trim.ToUpper;
    if StatusFichaStr.IsEmpty and ((OrigemStr = 'PDV_BALCAO') or (OrigemStr = 'PDV_DELIVERY')) then
      StatusFichaStr := 'F';
    Pedidos.Status_ficha := StatusFichaStr;

    DescontoVal := Max(0, GetJsonFloat(BodyJson, 'desconto', 'Desconto', PedidosResponse.Desconto));
    DescontoVal := Min(DescontoVal, Pedidos.Valor + Pedidos.Taxa_entrega);
    Pedidos.Desconto := DescontoVal;

    PagoStr := GetJsonStr(BodyJson, 'pago', 'Pago', PedidosResponse.Pago).Trim.ToUpper;
    if PagoStr.IsEmpty then
    begin
      if Pedidos.Vlr_pago > 0 then
        PagoStr := 'S'
      else
        PagoStr := 'N';
    end;
    Pedidos.Pago := PagoStr;

    if not EhAdmin then
    begin
      Pedidos.Cli := CliIdSessao;
      Pedidos.Origem := 'SITE';
      Pedidos.Mesa := 0;
      Pedidos.Status_ficha := '';
      Pedidos.Estado := '0';
      Pedidos.Valor := RoundTo(SubtotalCalculado, -2);
      Pedidos.Desconto := 0;
      Pedidos.Taxa_entrega := 5.00;
      Pedidos.Pago := 'N';
      Pedidos.Vlr_pago := 0;
      Pedidos.Troco := Max(0, PedidosResponse.Troco);
    end;

    // Itens
    if Length(PedidosResponse.Itens) > 0 then
    begin
      Itens := TArray<TPedEstResponse>(PedidosResponse.Itens);
      for i := Low(Itens) to High(Itens) do
      begin
        PedEst := TPedEst.Create(TDatabase.Connection);
        try
          PedEst.CriaTabela;
          PedEst.Codigo := Itens[i].Codigo;
          if PedEst.Codigo = 0 then
            PedEst.Codigo := GeraCodigo('PED_EST', 'PE_CODIGO');
          PedEst.Quantidade := Itens[i].Quantidade;
          PedEst.Pro := Itens[i].Pro;
          PedEst.Valor := Itens[i].Valor;
          PedEst.Nome := Copy(Itens[i].Nome, 1, 120);
          PedEst.Ped := Pedidos.Codigo;
          PedEst.Embalagem := Itens[i].Embalagem;
          PedEst.Gra := Itens[i].Gra;
          if Itens[i].Estado.Trim.IsEmpty then
            PedEst.Estado := 'A'
          else
            PedEst.Estado := Itens[i].Estado;
          PedEst.Obs := Copy(Itens[i].Obs, 1, 100);
          PedEst.Hora := Now;
          PedEst.SalvaNoBanco();

          if Length(Itens[i].Adicionais) > 0 then
          begin
            for a := Low(Itens[i].Adicionais) to High(Itens[i].Adicionais) do
            begin
              PedEstAdi := TPedEstAdicionais.Create(TDatabase.Connection);
              PedEstAdi.CriaTabela;
              try
                PedEstAdi.Codigo := PedEstAdi.GeraCodigo('PEA_CODIGO');
                PedEstAdi.CodPedEst := PedEst.Codigo;
                PedEstAdi.CodAdi := Itens[i].Adicionais[a].Codigo;
                PedEstAdi.Quantidade := Itens[i].Adicionais[a].Quantidade;
                PedEstAdi.Valor := Itens[i].Adicionais[a].Valor;
                PedEstAdi.Nome := Copy(Itens[i].Adicionais[a].Nome, 1, 50);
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

    // Pagamentos (unico ou dividido - apenas admin/PDV)
    PagArr := GetJsonArrayCI(BodyJson, 'pagamentos', 'Pagamentos');
    if EhAdmin and (PagArr <> nil) and (PagArr.Count > 0) then
    begin
      SomaPagValor := 0;
      SomaPagTroco := 0;
      PrimeiroTipoPgm := 0;
      for p := 0 to PagArr.Count - 1 do
      begin
        if not (PagArr.Items[p] is TJSONObject) then Continue;
        PagObj := TJSONObject(PagArr.Items[p]);
        TipoPgmPag := GetJsonInt(PagObj, 'tipo_pgm', 'Tipo_pgm', 0);
        if p = 0 then
          PrimeiroTipoPgm := TipoPgmPag;

        CodPag := GeraCodigo('PED_PAGAMENTOS', 'PP_CODIGO');
        QueryPag := TDatabase.Query;
        QueryPag.Clear;
        QueryPag.Add('INSERT INTO PED_PAGAMENTOS (PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO)');
        QueryPag.Add('VALUES (:CODIGO, :PED, :TIPO, :VALOR, :TROCO)');
        QueryPag.AddParam('CODIGO', CodPag);
        QueryPag.AddParam('PED', Pedidos.Codigo);
        QueryPag.AddParam('TIPO', TipoPgmPag);
        QueryPag.AddParam('VALOR', GetJsonFloat(PagObj, 'valor', 'Valor', 0));
        QueryPag.AddParam('TROCO', GetJsonFloat(PagObj, 'troco', 'Troco', 0));
        QueryPag.ExecSQL;

        SomaPagValor := SomaPagValor + GetJsonFloat(PagObj, 'valor', 'Valor', 0);
        SomaPagTroco := SomaPagTroco + GetJsonFloat(PagObj, 'troco', 'Troco', 0);
      end;

      if PagArr.Count > 1 then
        Pedidos.Tipo_pgm := 9
      else
        Pedidos.Tipo_pgm := PrimeiroTipoPgm;

      if SomaPagTroco > 0 then
        Pedidos.Troco := SomaPagTroco;

      TotalLiquido := Max(0, Pedidos.Valor + Pedidos.Taxa_entrega - DescontoVal);
      if (Pedidos.Pago = 'S') and (Pedidos.Vlr_pago <= 0) then
        Pedidos.Vlr_pago := Min(SomaPagValor, TotalLiquido);
    end;

    Pedidos.SalvaNoBanco(1);

    PedidosResponse.Codigo := Pedidos.Codigo;
    ResJson := PedidosResponse.ToJsonObject;
    ResJson.RemovePair('codigo');
    ResJson.AddPair('codigo', TJSONNumber.Create(Pedidos.Codigo));
    ResJson.RemovePair('valor');
    ResJson.AddPair('valor', TJSONNumber.Create(Pedidos.Valor));
    ResJson.RemovePair('taxa_entrega');
    ResJson.AddPair('taxa_entrega', TJSONNumber.Create(Pedidos.Taxa_entrega));
    ResJson.RemovePair('origem');
    ResJson.AddPair('origem', Pedidos.Origem);
    ResJson.RemovePair('desconto');
    ResJson.AddPair('desconto', TJSONNumber.Create(Pedidos.Desconto));
    ResJson.RemovePair('pago');
    ResJson.AddPair('pago', Pedidos.Pago);
    ResJson.RemovePair('tipo_pgm');
    ResJson.AddPair('tipo_pgm', TJSONNumber.Create(Pedidos.Tipo_pgm));
    ResJson.RemovePair('vlr_pago');
    ResJson.AddPair('vlr_pago', TJSONNumber.Create(Pedidos.Vlr_pago));
    ResJson.RemovePair('pagamentos');
    ResJson.AddPair('pagamentos', BuscaPagamentosJson(Pedidos.Codigo));
    Res.Send<TJSONObject>(ResJson).Status(THTTPStatus.Created);
  finally
    BodyJson.Free;
    PedidosResponse.Free;
    Pedidos.DisposeOf;
  end;
end;

class procedure TPedidosController.Put(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Pedidos: TPedidos;
  QueryExist: iQuery;
  BodyJson: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  Pedidos := nil;
  BodyJson := nil;
  try
    BodyJson := ParseJsonObjectSafe(Req.Body);
    Pedidos := TPedidos.Create(TDatabase.Connection).fromJson<TPedidos>(Req.Body);
    Pedidos.CriaTabela;

    // Preserva metadados do PDV se payload parcial (ex.: mudanca de status no Kanban)
    if Pedidos.Codigo > 0 then
    begin
      QueryExist := TDatabase.Query;
      QueryExist.Clear;
      QueryExist.Add('SELECT PED_MESA, PED_ORIGEM, PED_STATUS_FICHA, PED_DESCONTO, PED_PAGO');
      QueryExist.Add('FROM PEDIDOS WHERE PED_CODIGO = :CODIGO');
      QueryExist.AddParam('CODIGO', Pedidos.Codigo);
      QueryExist.Open;
      if not QueryExist.DataSet.IsEmpty then
      begin
        if (BodyJson = nil) or ((BodyJson.GetValue('mesa') = nil) and (BodyJson.GetValue('Mesa') = nil)) then
          Pedidos.Mesa := QueryExist.DataSet.FieldByName('PED_MESA').AsInteger;
        if (BodyJson = nil) or ((BodyJson.GetValue('origem') = nil) and (BodyJson.GetValue('Origem') = nil)) then
          Pedidos.Origem := QueryExist.DataSet.FieldByName('PED_ORIGEM').AsString;
        if (BodyJson = nil) or ((BodyJson.GetValue('status_ficha') = nil) and (BodyJson.GetValue('Status_ficha') = nil)) then
          Pedidos.Status_ficha := QueryExist.DataSet.FieldByName('PED_STATUS_FICHA').AsString;
        if (BodyJson = nil) or ((BodyJson.GetValue('desconto') = nil) and (BodyJson.GetValue('Desconto') = nil)) then
          Pedidos.Desconto := QueryExist.DataSet.FieldByName('PED_DESCONTO').AsCurrency;
        if (BodyJson = nil) or ((BodyJson.GetValue('pago') = nil) and (BodyJson.GetValue('Pago') = nil)) then
          Pedidos.Pago := QueryExist.DataSet.FieldByName('PED_PAGO').AsString;
      end;
    end;

    Pedidos.SalvaNoBanco(1);
    Res.Send<TJSONObject>(Pedidos.ToJsonObject);
  finally
    BodyJson.Free;
    Pedidos.DisposeOf;
  end;
end;

class procedure TPedidosController.Cancelar(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Id, CodMesa: Integer;
  Query, QueryUpd, QueryCheck: iQuery;
  ResObj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  Id := Req.Params.Items['id'].ToInteger();

  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT PED_CODIGO, PED_MESA FROM PEDIDOS WHERE PED_CODIGO = :ID');
  Query.AddParam('ID', Id);
  Query.Open;

  if Query.DataSet.IsEmpty then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Pedido nao encontrado')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  CodMesa := Query.DataSet.FieldByName('PED_MESA').AsInteger;

  QueryUpd := TDatabase.Query;
  QueryUpd.Clear;
  QueryUpd.Add('UPDATE PEDIDOS SET PED_ESTADO = ''4'', PED_STATUS_FICHA = ''E'' WHERE PED_CODIGO = :ID');
  QueryUpd.AddParam('ID', Id);
  QueryUpd.ExecSQL;

  if CodMesa > 0 then
  begin
    QueryCheck := TDatabase.Query;
    QueryCheck.Clear;
    QueryCheck.Add('SELECT FIRST 1 1 FROM PEDIDOS WHERE PED_MESA = :MESA AND PED_STATUS_FICHA = ''A''');
    QueryCheck.AddParam('MESA', CodMesa);
    QueryCheck.Open;
    if QueryCheck.DataSet.IsEmpty then
    begin
      QueryUpd.Clear;
      QueryUpd.Add('UPDATE MESAS SET MES_ESTADO = ''A'' WHERE MES_CODIGO = :MESA');
      QueryUpd.AddParam('MESA', CodMesa);
      QueryUpd.ExecSQL;
    end;
  end;

  ResObj := TJSONObject.Create;
  ResObj.AddPair('codigo', TJSONNumber.Create(Id));
  ResObj.AddPair('estado', '4');
  ResObj.AddPair('status_ficha', 'E');
  Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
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
      .Route('/pedidos/:id/cancelar')
        .Put(Cancelar)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/pedidos/cliente/:id')
        .Get(GetForIDCliente)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/pedidos/:id')
        .Get(GetForID)
        .Delete(Delete)
      .&End;
end;

initialization

Swagger
  .BasePath('v1')
    .Path('pedidos')
    .Tag('Pedido')
      .Get('Lista Todos(as)', 'Lista todos(as) os(as) Pedidos')
        .AddResponse(200, 'Operacao bem Sucedida')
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
        .AddResponse(200, 'Operacao bem Sucedida')
          .Schema(TPedidos).&End
        .AddResponse(404, 'Pedido nao encontrado(a)')
        .&End.AddResponse(400, 'BadRequest')
          .Schema(TAPIError).&End
        .AddResponse(500)
        .&End
      .&End
      .Delete('Apagar um(a) Pedido')
      .AddParamPath('id', 'id do(a) Pedido para deletar').Required(True)
        .Schema(SWAG_INTEGER).&End
        .AddResponse(404, 'Pedido nao encontrado(a)')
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
        .AddResponse(200, 'Operacao bem Sucedida')
          .Schema(TPedidos)
          .IsArray(True)
        .&End.AddResponse(400)
        .&End.AddResponse(500).&End
      .&End
    .&End

end.
