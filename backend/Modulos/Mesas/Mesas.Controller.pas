unit Mesas.Controller;

interface

uses
  Horse,
  Horse.Commons,
  Classes,
  SysUtils,
  System.Json,
  System.Math,
  System.SyncObjs,
  DB,
  UnitConnection.Model.Interfaces;

type
  TMesasController = class
  private
    class var FMesaLock: TCriticalSection;
    class function ParseJsonObj(const ABody: string): TJSONObject;
    class function GetJsonStr(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: string = ''): string;
    class function GetJsonFloat(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Double = 0): Double;
    class function GetJsonInt(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Integer = 0): Integer;
    class function GetJsonArr(Obj: TJSONObject; const Key1, Key2: string): TJSONArray;
    class function MesaExiste(CodMesa: Integer; out NomeMesa: string): Boolean;
    class function TravarMesaTx(const AQuery: iQuery; CodMesa: Integer): Boolean;
    class function ObterContaAbertaIdTx(const AQuery: iQuery; CodMesa: Integer): Integer;
    class function ObterContaAbertaId(CodMesa: Integer): Integer;
    class function RecalcularContaMesaTx(const AQuery: iQuery; CodPedido: Integer; out QtdItensAtivos: Integer): Double;
    class function RecalcularContaMesa(CodPedido: Integer; out QtdItensAtivos: Integer): Double;
    class function MontarPedidoJson(CodPedido: Integer): TJSONObject;
  public
    class procedure Router;
    class procedure Registrar;
    class procedure Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure CriarMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure AtualizarMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure DeletarMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure GetConta(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure AdicionarItens(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure RemoverItem(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure FecharConta(Req: THorseRequest; Res: THorseResponse; Next: TProc);
    class procedure PostStatus(Req: THorseRequest; Res: THorseResponse; Next: TProc);
  end;

implementation

uses
  UnitConstants,
  UnitDatabase,
  UnitFunctions,
  UnitPdvSchema.Service;

{ TMesasController }

class function TMesasController.ParseJsonObj(const ABody: string): TJSONObject;
var
  Val: TJSONValue;
begin
  Result := nil;
  if ABody.Trim.IsEmpty then Exit;
  Val := TJSONObject.ParseJSONValue(ABody);
  if Val is TJSONObject then
    Result := TJSONObject(Val)
  else
    Val.Free;
end;

class function TMesasController.GetJsonStr(Obj: TJSONObject; const Key1, Key2, DefaultVal: string): string;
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

class function TMesasController.GetJsonFloat(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Double): Double;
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

class function TMesasController.GetJsonInt(Obj: TJSONObject; const Key1, Key2: string; const DefaultVal: Integer): Integer;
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

class function TMesasController.GetJsonArr(Obj: TJSONObject; const Key1, Key2: string): TJSONArray;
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

class function TMesasController.MesaExiste(CodMesa: Integer; out NomeMesa: string): Boolean;
var
  Query: iQuery;
begin
  NomeMesa := '';
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT MES_CODIGO, MES_NOME FROM MESAS WHERE MES_CODIGO = :CODIGO');
  Query.AddParam('CODIGO', CodMesa);
  Query.Open;
  Result := not Query.DataSet.IsEmpty;
  if Result then
    NomeMesa := Query.DataSet.FieldByName('MES_NOME').AsString;
end;

class function TMesasController.TravarMesaTx(const AQuery: iQuery; CodMesa: Integer): Boolean;
begin
  AQuery.Clear;
  AQuery.Add('SELECT MES_CODIGO FROM MESAS WHERE MES_CODIGO = :MESA WITH LOCK');
  AQuery.AddParam('MESA', CodMesa);
  AQuery.Open;
  Result := not AQuery.DataSet.IsEmpty;
end;

class function TMesasController.ObterContaAbertaIdTx(const AQuery: iQuery; CodMesa: Integer): Integer;
begin
  Result := 0;
  AQuery.Clear;
  AQuery.Add('SELECT FIRST 1 PED_CODIGO FROM PEDIDOS');
  AQuery.Add('WHERE PED_MESA = :MESA AND PED_STATUS_FICHA = ''A''');
  AQuery.Add('ORDER BY PED_CODIGO DESC');
  AQuery.AddParam('MESA', CodMesa);
  AQuery.Open;
  if not AQuery.DataSet.IsEmpty then
    Result := AQuery.DataSet.FieldByName('PED_CODIGO').AsInteger;
end;

class function TMesasController.ObterContaAbertaId(CodMesa: Integer): Integer;
begin
  Result := ObterContaAbertaIdTx(TDatabase.Query, CodMesa);
end;

class function TMesasController.RecalcularContaMesaTx(const AQuery: iQuery; CodPedido: Integer; out QtdItensAtivos: Integer): Double;
var
  SubtotalItens, SubtotalAdi: Double;
begin
  AQuery.Clear;
  AQuery.Add('SELECT COUNT(*) AS QTD, COALESCE(SUM(COALESCE(PE_VALOR, 0) * COALESCE(PE_QUANTIDADE, 0)), 0) AS TOTAL_ITENS');
  AQuery.Add('FROM PED_EST');
  AQuery.Add('WHERE PE_PED = :PED AND COALESCE(PE_ESTADO, ''A'') <> ''E''');
  AQuery.AddParam('PED', CodPedido);
  AQuery.Open;

  QtdItensAtivos := AQuery.DataSet.FieldByName('QTD').AsInteger;
  SubtotalItens := AQuery.DataSet.FieldByName('TOTAL_ITENS').AsFloat;

  AQuery.Clear;
  AQuery.Add('SELECT COALESCE(SUM(COALESCE(A.PEA_VALOR, 0) * COALESCE(A.PEA_QUANTIDADE, 0)), 0) AS TOTAL_ADI');
  AQuery.Add('FROM PED_EST_ADICIONAIS A');
  AQuery.Add('JOIN PED_EST E ON E.PE_CODIGO = A.PEA_PE');
  AQuery.Add('WHERE E.PE_PED = :PED AND COALESCE(E.PE_ESTADO, ''A'') <> ''E''');
  AQuery.AddParam('PED', CodPedido);
  AQuery.Open;

  SubtotalAdi := AQuery.DataSet.FieldByName('TOTAL_ADI').AsFloat;
  Result := SubtotalItens + SubtotalAdi;
end;

class function TMesasController.RecalcularContaMesa(CodPedido: Integer; out QtdItensAtivos: Integer): Double;
begin
  Result := RecalcularContaMesaTx(TDatabase.Query, CodPedido, QtdItensAtivos);
end;

class function TMesasController.MontarPedidoJson(CodPedido: Integer): TJSONObject;
var
  QueryPed, QueryItens, QueryAdi, QueryPag: iQuery;
  ItensArr, AdiArr, PagArr: TJSONArray;
  ItemObj, AdiObj, PagObj: TJSONObject;
  CodItem: Integer;
begin
  Result := nil;
  QueryPed := TDatabase.Query;
  QueryPed.Clear;
  QueryPed.Add('SELECT * FROM PEDIDOS WHERE PED_CODIGO = :PED');
  QueryPed.AddParam('PED', CodPedido);
  QueryPed.Open;

  if QueryPed.DataSet.IsEmpty then
    Exit;

  Result := TJSONObject.Create;
  Result.AddPair('codigo', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_CODIGO').AsInteger));
  Result.AddPair('cli_nome', QueryPed.DataSet.FieldByName('PED_CLI_NOME').AsString);
  Result.AddPair('valor', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_VALOR').AsFloat));
  Result.AddPair('data', LocalToUTC_ISO8601(QueryPed.DataSet.FieldByName('PED_DATA').AsDateTime));
  Result.AddPair('data_iso', TPdvSchemaService.DateToIsoStr(QueryPed.DataSet.FieldByName('PED_DATA').AsDateTime));
  Result.AddPair('cli', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_CLI').AsInteger));
  Result.AddPair('obs', QueryPed.DataSet.FieldByName('PED_OBS').AsString);
  Result.AddPair('troco', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_TROCO').AsCurrency));
  Result.AddPair('taxa_entrega', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_TAXA_ENTREGA').AsCurrency));
  Result.AddPair('end_entrega', QueryPed.DataSet.FieldByName('PED_END_ENTREGA').AsString);
  Result.AddPair('tipo_pgm', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_TIPO_PGM').AsInteger));
  Result.AddPair('hora', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_HORA').AsDateTime));
  Result.AddPair('hora_str', TPdvSchemaService.TimeToStrSafe(QueryPed.DataSet.FieldByName('PED_HORA').AsDateTime));
  Result.AddPair('estado', QueryPed.DataSet.FieldByName('PED_ESTADO').AsString);
  Result.AddPair('vlr_pago', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_VLR_PAGO').AsCurrency));
  Result.AddPair('mesa', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_MESA').AsInteger));
  Result.AddPair('origem', QueryPed.DataSet.FieldByName('PED_ORIGEM').AsString.Trim);
  Result.AddPair('status_ficha', QueryPed.DataSet.FieldByName('PED_STATUS_FICHA').AsString.Trim);
  Result.AddPair('desconto', TJSONNumber.Create(QueryPed.DataSet.FieldByName('PED_DESCONTO').AsCurrency));
  Result.AddPair('pago', QueryPed.DataSet.FieldByName('PED_PAGO').AsString.Trim);

  ItensArr := TJSONArray.Create;
  QueryItens := TDatabase.Query;
  QueryItens.Clear;
  QueryItens.Add('SELECT * FROM PED_EST WHERE PE_PED = :PED AND COALESCE(PE_ESTADO, ''A'') <> ''E'' ORDER BY PE_CODIGO');
  QueryItens.AddParam('PED', CodPedido);
  QueryItens.Open;
  QueryItens.DataSet.First;
  while not QueryItens.DataSet.Eof do
  begin
    CodItem := QueryItens.DataSet.FieldByName('PE_CODIGO').AsInteger;
    ItemObj := TJSONObject.Create;
    ItemObj.AddPair('codigo', TJSONNumber.Create(CodItem));
    ItemObj.AddPair('pro', TJSONNumber.Create(QueryItens.DataSet.FieldByName('PE_PRO').AsInteger));
    ItemObj.AddPair('nome', QueryItens.DataSet.FieldByName('PE_NOME').AsString);
    ItemObj.AddPair('quantidade', TJSONNumber.Create(QueryItens.DataSet.FieldByName('PE_QUANTIDADE').AsFloat));
    ItemObj.AddPair('valor', TJSONNumber.Create(QueryItens.DataSet.FieldByName('PE_VALOR').AsFloat));
    ItemObj.AddPair('ped', TJSONNumber.Create(CodPedido));
    ItemObj.AddPair('embalagem', QueryItens.DataSet.FieldByName('PE_EMBALAGEM').AsString);
    ItemObj.AddPair('gra', TJSONNumber.Create(QueryItens.DataSet.FieldByName('PE_GRA').AsInteger));
    ItemObj.AddPair('estado', QueryItens.DataSet.FieldByName('PE_ESTADO').AsString);
    ItemObj.AddPair('obs', QueryItens.DataSet.FieldByName('PE_OBS').AsString);
    ItemObj.AddPair('hora', TJSONNumber.Create(QueryItens.DataSet.FieldByName('PE_HORA').AsDateTime));
    ItemObj.AddPair('hora_str', TPdvSchemaService.TimeToStrSafe(QueryItens.DataSet.FieldByName('PE_HORA').AsDateTime));

    AdiArr := TJSONArray.Create;
    QueryAdi := TDatabase.Query;
    QueryAdi.Clear;
    QueryAdi.Add('SELECT PEA_CODIGO, PEA_PE, PEA_ADI, PEA_NOME, PEA_QUANTIDADE, PEA_VALOR');
    QueryAdi.Add('FROM PED_EST_ADICIONAIS WHERE PEA_PE = :PE ORDER BY PEA_CODIGO');
    QueryAdi.AddParam('PE', CodItem);
    QueryAdi.Open;
    QueryAdi.DataSet.First;
    while not QueryAdi.DataSet.Eof do
    begin
      AdiObj := TJSONObject.Create;
      AdiObj.AddPair('codigo', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_CODIGO').AsInteger));
      AdiObj.AddPair('codAdi', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_ADI').AsInteger));
      AdiObj.AddPair('nome', QueryAdi.DataSet.FieldByName('PEA_NOME').AsString);
      AdiObj.AddPair('quantidade', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_QUANTIDADE').AsFloat));
      AdiObj.AddPair('valor', TJSONNumber.Create(QueryAdi.DataSet.FieldByName('PEA_VALOR').AsFloat));
      AdiArr.AddElement(AdiObj);
      QueryAdi.DataSet.Next;
    end;
    ItemObj.AddPair('adicionais', AdiArr);
    ItensArr.AddElement(ItemObj);
    QueryItens.DataSet.Next;
  end;
  Result.AddPair('itens', ItensArr);

  PagArr := TJSONArray.Create;
  QueryPag := TDatabase.Query;
  QueryPag.Clear;
  QueryPag.Add('SELECT PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO FROM PED_PAGAMENTOS WHERE PP_PED = :PED ORDER BY PP_CODIGO');
  QueryPag.AddParam('PED', CodPedido);
  QueryPag.Open;
  QueryPag.DataSet.First;
  while not QueryPag.DataSet.Eof do
  begin
    PagObj := TJSONObject.Create;
    PagObj.AddPair('codigo', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_CODIGO').AsInteger));
    PagObj.AddPair('ped', TJSONNumber.Create(CodPedido));
    PagObj.AddPair('tipo_pgm', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TIPO_PGM').AsInteger));
    PagObj.AddPair('valor', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_VALOR').AsFloat));
    PagObj.AddPair('troco', TJSONNumber.Create(QueryPag.DataSet.FieldByName('PP_TROCO').AsFloat));
    PagArr.AddElement(PagObj);
    QueryPag.DataSet.Next;
  end;
  Result.AddPair('pagamentos', PagArr);
end;

class procedure TMesasController.Get(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  Arr: TJSONArray;
  Obj: TJSONObject;
  PedCodigo: Integer;
begin
  TPdvSchemaService.GarantirEstrutura;
  Arr := TJSONArray.Create;
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT M.MES_CODIGO, M.MES_NOME, M.MES_ESTADO,');
  Query.Add('  P.PED_CODIGO, P.PED_VALOR, P.PED_HORA, P.PED_CLI_NOME,');
  Query.Add('  (SELECT COUNT(*) FROM PED_EST E WHERE E.PE_PED = P.PED_CODIGO AND COALESCE(E.PE_ESTADO, ''A'') <> ''E'') AS QTD_ITENS');
  Query.Add('FROM MESAS M');
  Query.Add('LEFT JOIN PEDIDOS P ON P.PED_CODIGO = (');
  Query.Add('  SELECT MAX(P2.PED_CODIGO) FROM PEDIDOS P2');
  Query.Add('  WHERE P2.PED_MESA = M.MES_CODIGO AND P2.PED_STATUS_FICHA = ''A''');
  Query.Add(')');
  Query.Add('ORDER BY M.MES_CODIGO');
  Query.Open;

  Query.DataSet.First;
  while not Query.DataSet.Eof do
  begin
    PedCodigo := Query.DataSet.FieldByName('PED_CODIGO').AsInteger;
    Obj := TJSONObject.Create;
    Obj.AddPair('codigo', TJSONNumber.Create(Query.DataSet.FieldByName('MES_CODIGO').AsInteger));
    Obj.AddPair('nome', Query.DataSet.FieldByName('MES_NOME').AsString.Trim);
    if PedCodigo > 0 then
      Obj.AddPair('estado', 'O')
    else
      Obj.AddPair('estado', 'A');
    Obj.AddPair('pedido_codigo', TJSONNumber.Create(PedCodigo));
    Obj.AddPair('valor', TJSONNumber.Create(Query.DataSet.FieldByName('PED_VALOR').AsFloat));
    Obj.AddPair('qtd_itens', TJSONNumber.Create(Query.DataSet.FieldByName('QTD_ITENS').AsInteger));
    Obj.AddPair('cli_nome', Query.DataSet.FieldByName('PED_CLI_NOME').AsString.Trim);
    if PedCodigo > 0 then
      Obj.AddPair('hora_abertura', TPdvSchemaService.TimeToStrSafe(Query.DataSet.FieldByName('PED_HORA').AsDateTime))
    else
      Obj.AddPair('hora_abertura', '');
    Arr.AddElement(Obj);
    Query.DataSet.Next;
  end;
  Res.Send<TJSONArray>(Arr);
end;

class procedure TMesasController.GetMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  CodMesa, PedCodigo: Integer;
  Obj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  if not Req.Params.ContainsKey('codigo') then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Codigo da mesa nao informado')).Status(THTTPStatus.BadRequest);
    Exit;
  end;

  CodMesa := Req.Params.Items['codigo'].ToInteger();
  Query := TDatabase.Query;
  Query.Clear;
  Query.Add('SELECT M.MES_CODIGO, M.MES_NOME, M.MES_ESTADO, P.PED_CODIGO, P.PED_VALOR');
  Query.Add('FROM MESAS M');
  Query.Add('LEFT JOIN PEDIDOS P ON P.PED_CODIGO = (');
  Query.Add('  SELECT MAX(P2.PED_CODIGO) FROM PEDIDOS P2');
  Query.Add('  WHERE P2.PED_MESA = M.MES_CODIGO AND P2.PED_STATUS_FICHA = ''A''');
  Query.Add(')');
  Query.Add('WHERE M.MES_CODIGO = :CODIGO');
  Query.AddParam('CODIGO', CodMesa);
  Query.Open;

  if Query.DataSet.IsEmpty then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  PedCodigo := Query.DataSet.FieldByName('PED_CODIGO').AsInteger;
  Obj := TJSONObject.Create;
  Obj.AddPair('codigo', TJSONNumber.Create(Query.DataSet.FieldByName('MES_CODIGO').AsInteger));
  Obj.AddPair('nome', Query.DataSet.FieldByName('MES_NOME').AsString.Trim);
  if PedCodigo > 0 then
    Obj.AddPair('estado', 'O')
  else
    Obj.AddPair('estado', 'A');
  Obj.AddPair('pedido_codigo', TJSONNumber.Create(PedCodigo));
  Obj.AddPair('valor', TJSONNumber.Create(Query.DataSet.FieldByName('PED_VALOR').AsFloat));
  Res.Send<TJSONObject>(Obj);
end;

class procedure TMesasController.CriarMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  BodyObj, ResObj: TJSONObject;
  Nome: string;
  Codigo: Integer;
  Query: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  BodyObj := ParseJsonObj(Req.Body);
  try
    Nome := GetJsonStr(BodyObj, 'nome', 'Nome', '').Trim;
    Codigo := GeraCodigo('MESAS', 'MES_CODIGO');
    if Nome.IsEmpty then
      Nome := 'Mesa ' + Format('%.2d', [Codigo]);
    Nome := Copy(Nome, 1, 50);

    Query := TDatabase.Query;
    Query.Clear;
    Query.Add('INSERT INTO MESAS (MES_CODIGO, MES_NOME, MES_ESTADO) VALUES (:CODIGO, :NOME, ''A'')');
    Query.AddParam('CODIGO', Codigo);
    Query.AddParam('NOME', Nome);
    Query.ExecSQL;

    ResObj := TJSONObject.Create;
    ResObj.AddPair('codigo', TJSONNumber.Create(Codigo));
    ResObj.AddPair('nome', Nome);
    ResObj.AddPair('estado', 'A');
    ResObj.AddPair('pedido_codigo', TJSONNumber.Create(0));
    ResObj.AddPair('valor', TJSONNumber.Create(0));
    ResObj.AddPair('qtd_itens', TJSONNumber.Create(0));
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.Created);
  finally
    BodyObj.Free;
  end;
end;

class procedure TMesasController.AtualizarMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  BodyObj, ResObj: TJSONObject;
  CodMesa: Integer;
  Nome, NomeAtual: string;
  Query: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  CodMesa := Req.Params.Items['codigo'].ToInteger();
  if not MesaExiste(CodMesa, NomeAtual) then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  BodyObj := ParseJsonObj(Req.Body);
  try
    Nome := GetJsonStr(BodyObj, 'nome', 'Nome', '').Trim;
    if Nome.IsEmpty then
    begin
      Res.Send(TJSONObject.Create.AddPair('error', 'Nome da mesa e obrigatorio')).Status(THTTPStatus.BadRequest);
      Exit;
    end;
    Nome := Copy(Nome, 1, 50);

    Query := TDatabase.Query;
    Query.Clear;
    Query.Add('UPDATE MESAS SET MES_NOME = :NOME WHERE MES_CODIGO = :CODIGO');
    Query.AddParam('NOME', Nome);
    Query.AddParam('CODIGO', CodMesa);
    Query.ExecSQL;

    ResObj := TJSONObject.Create;
    ResObj.AddPair('codigo', TJSONNumber.Create(CodMesa));
    ResObj.AddPair('nome', Nome);
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
  finally
    BodyObj.Free;
  end;
end;

class procedure TMesasController.DeletarMesa(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  CodMesa: Integer;
  TxQuery: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  CodMesa := Req.Params.Items['codigo'].ToInteger();

  FMesaLock.Enter;
  try
    TxQuery := TDatabase.Query;
    TPdvSchemaService.BeginTx(TxQuery);
    try
      if not TravarMesaTx(TxQuery, CodMesa) then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
        Exit;
      end;

      if ObterContaAbertaIdTx(TxQuery, CodMesa) > 0 then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Nao e possivel excluir uma mesa ocupada.')).Status(THTTPStatus.BadRequest);
        Exit;
      end;

      TxQuery.Clear;
      TxQuery.Add('DELETE FROM MESAS WHERE MES_CODIGO = :CODIGO');
      TxQuery.AddParam('CODIGO', CodMesa);
      TxQuery.ExecSQL;

      TPdvSchemaService.CommitTx(TxQuery);
    except
      TPdvSchemaService.RollbackTx(TxQuery);
      raise;
    end;
  finally
    FMesaLock.Leave;
  end;

  Res.Send('').Status(THTTPStatus.NoContent);
end;

class procedure TMesasController.GetConta(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  CodMesa, CodPedido: Integer;
  NomeMesa: string;
  ResObj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  CodMesa := Req.Params.Items['codigo'].ToInteger();
  if not MesaExiste(CodMesa, NomeMesa) then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  CodPedido := ObterContaAbertaId(CodMesa);
  ResObj := TJSONObject.Create;
  ResObj.AddPair('mesa', TJSONNumber.Create(CodMesa));
  ResObj.AddPair('mesa_nome', NomeMesa.Trim);
  if CodPedido <= 0 then
  begin
    ResObj.AddPair('aberta', TJSONBool.Create(False));
    ResObj.AddPair('pedido', TJSONNull.Create);
  end
  else
  begin
    ResObj.AddPair('aberta', TJSONBool.Create(True));
    ResObj.AddPair('pedido', MontarPedidoJson(CodPedido));
  end;
  Res.Send<TJSONObject>(ResObj);
end;

class procedure TMesasController.AdicionarItens(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  CodMesa, CodPedido, CodItem, CodAdi, i, a, QtdAtivos: Integer;
  NomeMesa, CliNome, ObsPed, NomeItem, ObsItem, EmbItem: string;
  BodyObj, ItemObj, AdiObj, ResObj, LancadoObj: TJSONObject;
  ItensArr, AdiArr, LancadosArr: TJSONArray;
  TxQuery: iQuery;
  NovoTotal, QtdItem, VlrItem: Double;
begin
  TPdvSchemaService.GarantirEstrutura;
  CodMesa := Req.Params.Items['codigo'].ToInteger();
  if not MesaExiste(CodMesa, NomeMesa) then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  BodyObj := ParseJsonObj(Req.Body);
  LancadosArr := nil;
  try
    ItensArr := GetJsonArr(BodyObj, 'itens', 'Itens');
    if (ItensArr = nil) or (ItensArr.Count = 0) then
    begin
      Res.Send(TJSONObject.Create.AddPair('error', 'Informe ao menos um item para lancar na mesa.')).Status(THTTPStatus.BadRequest);
      Exit;
    end;

    CliNome := GetJsonStr(BodyObj, 'cli_nome', 'Cli_nome', '').Trim;
    ObsPed := GetJsonStr(BodyObj, 'obs', 'Obs', '').Trim;

    LancadosArr := TJSONArray.Create;
    FMesaLock.Enter;
    try
      TxQuery := TDatabase.Query;
      TPdvSchemaService.BeginTx(TxQuery);
      try
        if not TravarMesaTx(TxQuery, CodMesa) then
        begin
          TPdvSchemaService.RollbackTx(TxQuery);
          FreeAndNil(LancadosArr);
          Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
          Exit;
        end;

        CodPedido := ObterContaAbertaIdTx(TxQuery, CodMesa);
      if CodPedido <= 0 then
      begin
        CodPedido := TPdvSchemaService.NextIdTx(TxQuery, 'PEDIDOS', 'PED_CODIGO');
        if CliNome.IsEmpty then
          CliNome := NomeMesa.Trim;

        TxQuery.Clear;
        TxQuery.Add('INSERT INTO PEDIDOS (');
        TxQuery.Add('  PED_CODIGO, PED_DATA, PED_HORA, PED_CLI, PED_CLI_NOME, PED_VALOR,');
        TxQuery.Add('  PED_OBS, PED_TROCO, PED_TAXA_ENTREGA, PED_TIPO_PGM, PED_ESTADO, PED_VLR_PAGO,');
        TxQuery.Add('  PED_MESA, PED_ORIGEM, PED_STATUS_FICHA, PED_DESCONTO, PED_PAGO');
        TxQuery.Add(') VALUES (');
        TxQuery.Add('  :CODIGO, :DATA, :HORA, 0, :CLI_NOME, 0,');
        TxQuery.Add('  :OBS, 0, 0, 0, ''0'', 0,');
        TxQuery.Add('  :MESA, ''PDV_MESA'', ''A'', 0, ''N''');
        TxQuery.Add(')');
        TxQuery.AddParam('CODIGO', CodPedido);
        TxQuery.AddParam('DATA', Date);
        TxQuery.AddParam('HORA', Now);
        TxQuery.AddParam('CLI_NOME', Copy(CliNome, 1, 200));
        TxQuery.AddParam('OBS', Copy(ObsPed, 1, 100));
        TxQuery.AddParam('MESA', CodMesa);
        TxQuery.ExecSQL;
      end
      else if (not CliNome.IsEmpty) or (not ObsPed.IsEmpty) then
      begin
        if not CliNome.IsEmpty then
        begin
          TxQuery.Clear;
          TxQuery.Add('UPDATE PEDIDOS SET PED_CLI_NOME = :CLI_NOME WHERE PED_CODIGO = :PED');
          TxQuery.AddParam('CLI_NOME', Copy(CliNome, 1, 200));
          TxQuery.AddParam('PED', CodPedido);
          TxQuery.ExecSQL;
        end;
        if not ObsPed.IsEmpty then
        begin
          TxQuery.Clear;
          TxQuery.Add('UPDATE PEDIDOS SET PED_OBS = :OBS WHERE PED_CODIGO = :PED');
          TxQuery.AddParam('OBS', Copy(ObsPed, 1, 100));
          TxQuery.AddParam('PED', CodPedido);
          TxQuery.ExecSQL;
        end;
      end;

      for i := 0 to ItensArr.Count - 1 do
      begin
        if not (ItensArr.Items[i] is TJSONObject) then Continue;
        ItemObj := TJSONObject(ItensArr.Items[i]);

        CodItem := TPdvSchemaService.NextIdTx(TxQuery, 'PED_EST', 'PE_CODIGO');
        NomeItem := Copy(GetJsonStr(ItemObj, 'nome', 'Nome', 'Item'), 1, 120);
        QtdItem := GetJsonFloat(ItemObj, 'quantidade', 'Quantidade', 1);
        if QtdItem <= 0 then QtdItem := 1;
        VlrItem := GetJsonFloat(ItemObj, 'valor', 'Valor', 0);
        ObsItem := Copy(GetJsonStr(ItemObj, 'obs', 'Obs', ''), 1, 100);
        EmbItem := Copy(GetJsonStr(ItemObj, 'embalagem', 'Embalagem', 'UN'), 1, 10);

        TxQuery.Clear;
        TxQuery.Add('INSERT INTO PED_EST (');
        TxQuery.Add('  PE_CODIGO, PE_PED, PE_PRO, PE_NOME, PE_QUANTIDADE, PE_VALOR,');
        TxQuery.Add('  PE_EMBALAGEM, PE_GRA, PE_ESTADO, PE_OBS, PE_HORA');
        TxQuery.Add(') VALUES (');
        TxQuery.Add('  :CODIGO, :PED, :PRO, :NOME, :QTD, :VALOR,');
        TxQuery.Add('  :EMB, :GRA, ''A'', :OBS, :HORA');
        TxQuery.Add(')');
        TxQuery.AddParam('CODIGO', CodItem);
        TxQuery.AddParam('PED', CodPedido);
        TxQuery.AddParam('PRO', GetJsonInt(ItemObj, 'pro', 'Pro', 0));
        TxQuery.AddParam('NOME', NomeItem);
        TxQuery.AddParam('QTD', QtdItem);
        TxQuery.AddParam('VALOR', VlrItem);
        TxQuery.AddParam('EMB', EmbItem);
        TxQuery.AddParam('GRA', GetJsonInt(ItemObj, 'gra', 'Gra', 0));
        TxQuery.AddParam('OBS', ObsItem);
        TxQuery.AddParam('HORA', Now);
        TxQuery.ExecSQL;

        LancadoObj := TJSONObject.Create;
        LancadoObj.AddPair('codigo', TJSONNumber.Create(CodItem));
        LancadoObj.AddPair('nome', NomeItem);
        LancadoObj.AddPair('quantidade', TJSONNumber.Create(QtdItem));
        LancadoObj.AddPair('valor', TJSONNumber.Create(VlrItem));
        LancadoObj.AddPair('obs', ObsItem);

        AdiArr := GetJsonArr(ItemObj, 'adicionais', 'Adicionais');
        if (AdiArr <> nil) and (AdiArr.Count > 0) then
        begin
          LancadoObj.AddPair('adicionais', AdiArr.Clone as TJSONArray);
          for a := 0 to AdiArr.Count - 1 do
          begin
            if not (AdiArr.Items[a] is TJSONObject) then Continue;
            AdiObj := TJSONObject(AdiArr.Items[a]);
            if GetJsonInt(AdiObj, 'codigo', 'CodAdi', 0) <= 0 then Continue;
            CodAdi := TPdvSchemaService.NextIdTx(TxQuery, 'PED_EST_ADICIONAIS', 'PEA_CODIGO');
            TxQuery.Clear;
            TxQuery.Add('INSERT INTO PED_EST_ADICIONAIS (PEA_CODIGO, PEA_PE, PEA_ADI, PEA_NOME, PEA_QUANTIDADE, PEA_VALOR)');
            TxQuery.Add('VALUES (:CODIGO, :PE, :ADI, :NOME, :QTD, :VALOR)');
            TxQuery.AddParam('CODIGO', CodAdi);
            TxQuery.AddParam('PE', CodItem);
            TxQuery.AddParam('ADI', GetJsonInt(AdiObj, 'codigo', 'CodAdi', 0));
            TxQuery.AddParam('NOME', Copy(GetJsonStr(AdiObj, 'nome', 'Nome', ''), 1, 50));
            TxQuery.AddParam('QTD', GetJsonFloat(AdiObj, 'quantidade', 'Quantidade', 1));
            TxQuery.AddParam('VALOR', GetJsonFloat(AdiObj, 'valor', 'Valor', 0));
            TxQuery.ExecSQL;
          end;
        end;
        LancadosArr.AddElement(LancadoObj);
      end;

      NovoTotal := RecalcularContaMesaTx(TxQuery, CodPedido, QtdAtivos);
      TxQuery.Clear;
      TxQuery.Add('UPDATE PEDIDOS SET PED_VALOR = :VALOR WHERE PED_CODIGO = :PED');
      TxQuery.AddParam('VALOR', NovoTotal);
      TxQuery.AddParam('PED', CodPedido);
      TxQuery.ExecSQL;

      TxQuery.Clear;
      TxQuery.Add('UPDATE MESAS SET MES_ESTADO = ''O'' WHERE MES_CODIGO = :MESA');
      TxQuery.AddParam('MESA', CodMesa);
      TxQuery.ExecSQL;

      TPdvSchemaService.CommitTx(TxQuery);
    except
      TPdvSchemaService.RollbackTx(TxQuery);
      LancadosArr.Free;
      raise;
    end;
    finally
      FMesaLock.Leave;
    end;

    ResObj := TJSONObject.Create;
    ResObj.AddPair('aberta', TJSONBool.Create(True));
    ResObj.AddPair('mesa', TJSONNumber.Create(CodMesa));
    ResObj.AddPair('mesa_nome', NomeMesa.Trim);
    ResObj.AddPair('pedido', MontarPedidoJson(CodPedido));
    ResObj.AddPair('itens_lancados', LancadosArr);
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
  finally
    BodyObj.Free;
  end;
end;

class procedure TMesasController.RemoverItem(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  CodMesa, CodItem, CodPedido, QtdAtivos: Integer;
  NomeMesa: string;
  NovoTotal: Double;
  TxQuery: iQuery;
  ResObj: TJSONObject;
begin
  TPdvSchemaService.GarantirEstrutura;
  CodMesa := Req.Params.Items['codigo'].ToInteger();
  CodItem := Req.Params.Items['itemId'].ToInteger();

  if not MesaExiste(CodMesa, NomeMesa) then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  FMesaLock.Enter;
  try
    TxQuery := TDatabase.Query;
    TPdvSchemaService.BeginTx(TxQuery);
    try
      if not TravarMesaTx(TxQuery, CodMesa) then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
        Exit;
      end;

      CodPedido := ObterContaAbertaIdTx(TxQuery, CodMesa);
      if CodPedido <= 0 then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao possui conta aberta')).Status(THTTPStatus.BadRequest);
        Exit;
      end;

      TxQuery.Clear;
      TxQuery.Add('UPDATE PED_EST SET PE_ESTADO = ''E'' WHERE PE_CODIGO = :ITEM AND PE_PED = :PED');
      TxQuery.AddParam('ITEM', CodItem);
      TxQuery.AddParam('PED', CodPedido);
      TxQuery.ExecSQL;

      NovoTotal := RecalcularContaMesaTx(TxQuery, CodPedido, QtdAtivos);

      if QtdAtivos <= 0 then
      begin
        TxQuery.Clear;
        TxQuery.Add('UPDATE PEDIDOS SET PED_VALOR = 0, PED_STATUS_FICHA = ''E'', PED_ESTADO = ''4'' WHERE PED_CODIGO = :PED');
        TxQuery.AddParam('PED', CodPedido);
        TxQuery.ExecSQL;

        TxQuery.Clear;
        TxQuery.Add('UPDATE MESAS SET MES_ESTADO = ''A'' WHERE MES_CODIGO = :MESA');
        TxQuery.AddParam('MESA', CodMesa);
        TxQuery.ExecSQL;
      end
      else
      begin
        TxQuery.Clear;
        TxQuery.Add('UPDATE PEDIDOS SET PED_VALOR = :VALOR WHERE PED_CODIGO = :PED');
        TxQuery.AddParam('VALOR', NovoTotal);
        TxQuery.AddParam('PED', CodPedido);
        TxQuery.ExecSQL;
      end;

      TPdvSchemaService.CommitTx(TxQuery);
    except
      TPdvSchemaService.RollbackTx(TxQuery);
      raise;
    end;
  finally
    FMesaLock.Leave;
  end;

  ResObj := TJSONObject.Create;
  ResObj.AddPair('mesa', TJSONNumber.Create(CodMesa));
  ResObj.AddPair('mesa_nome', NomeMesa.Trim);

  if QtdAtivos <= 0 then
  begin
    ResObj.AddPair('aberta', TJSONBool.Create(False));
    ResObj.AddPair('pedido', TJSONNull.Create);
  end
  else
  begin
    ResObj.AddPair('aberta', TJSONBool.Create(True));
    ResObj.AddPair('pedido', MontarPedidoJson(CodPedido));
  end;

  Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
end;

class procedure TMesasController.FecharConta(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  CodMesa, CodPedido, QtdAtivos, i, CodPag, TipoPgmPag, TipoPgmFinal, PrimeiroTipo: Integer;
  NomeMesa, CliNome, ObsPed: string;
  BodyObj, PagObj, ResObj: TJSONObject;
  PagArr: TJSONArray;
  Subtotal, Desconto, TotalLiquido, SomaPag, SomaTroco, VlrPag, TrocoPag: Double;
  TxQuery: iQuery;
begin
  TPdvSchemaService.GarantirEstrutura;
  CodMesa := Req.Params.Items['codigo'].ToInteger();
  if not MesaExiste(CodMesa, NomeMesa) then
  begin
    Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
    Exit;
  end;

  BodyObj := ParseJsonObj(Req.Body);
  try
    PagArr := GetJsonArr(BodyObj, 'pagamentos', 'Pagamentos');
    if (PagArr = nil) or (PagArr.Count = 0) then
    begin
      Res.Send(TJSONObject.Create.AddPair('error', 'Informe ao menos uma forma de pagamento para fechar a conta.')).Status(THTTPStatus.BadRequest);
      Exit;
    end;

    FMesaLock.Enter;
    try
      TxQuery := TDatabase.Query;
      TPdvSchemaService.BeginTx(TxQuery);
      try
        if not TravarMesaTx(TxQuery, CodMesa) then
        begin
          TPdvSchemaService.RollbackTx(TxQuery);
          Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao encontrada')).Status(THTTPStatus.NotFound);
          Exit;
        end;

        CodPedido := ObterContaAbertaIdTx(TxQuery, CodMesa);
      if CodPedido <= 0 then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Mesa nao possui conta aberta para fechar')).Status(THTTPStatus.BadRequest);
        Exit;
      end;

      Subtotal := RecalcularContaMesaTx(TxQuery, CodPedido, QtdAtivos);
      if QtdAtivos <= 0 then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Conta da mesa nao possui itens ativos')).Status(THTTPStatus.BadRequest);
        Exit;
      end;

      Desconto := Max(0, GetJsonFloat(BodyObj, 'desconto', 'Desconto', 0));
      if Desconto > Subtotal then
        Desconto := Subtotal;
      TotalLiquido := Max(0, Subtotal - Desconto);

      SomaPag := 0;
      SomaTroco := 0;
      PrimeiroTipo := 0;
      for i := 0 to PagArr.Count - 1 do
      begin
        if not (PagArr.Items[i] is TJSONObject) then Continue;
        PagObj := TJSONObject(PagArr.Items[i]);
        VlrPag := GetJsonFloat(PagObj, 'valor', 'Valor', 0);
        TrocoPag := GetJsonFloat(PagObj, 'troco', 'Troco', 0);
        SomaPag := SomaPag + VlrPag;
        SomaTroco := SomaTroco + TrocoPag;
        if i = 0 then
          PrimeiroTipo := GetJsonInt(PagObj, 'tipo_pgm', 'Tipo_pgm', 0);
      end;

      if SomaPag < (TotalLiquido - 0.01) then
      begin
        TPdvSchemaService.RollbackTx(TxQuery);
        Res.Send(TJSONObject.Create.AddPair('error', 'Valor pago e menor que o total liquido da conta.')).Status(THTTPStatus.BadRequest);
        Exit;
      end;

      TxQuery.Clear;
      TxQuery.Add('DELETE FROM PED_PAGAMENTOS WHERE PP_PED = :PED');
      TxQuery.AddParam('PED', CodPedido);
      TxQuery.ExecSQL;

      for i := 0 to PagArr.Count - 1 do
      begin
        if not (PagArr.Items[i] is TJSONObject) then Continue;
        PagObj := TJSONObject(PagArr.Items[i]);
        TipoPgmPag := GetJsonInt(PagObj, 'tipo_pgm', 'Tipo_pgm', 0);
        VlrPag := GetJsonFloat(PagObj, 'valor', 'Valor', 0);
        TrocoPag := GetJsonFloat(PagObj, 'troco', 'Troco', 0);

        CodPag := TPdvSchemaService.NextIdTx(TxQuery, 'PED_PAGAMENTOS', 'PP_CODIGO');
        TxQuery.Clear;
        TxQuery.Add('INSERT INTO PED_PAGAMENTOS (PP_CODIGO, PP_PED, PP_TIPO_PGM, PP_VALOR, PP_TROCO)');
        TxQuery.Add('VALUES (:CODIGO, :PED, :TIPO, :VALOR, :TROCO)');
        TxQuery.AddParam('CODIGO', CodPag);
        TxQuery.AddParam('PED', CodPedido);
        TxQuery.AddParam('TIPO', TipoPgmPag);
        TxQuery.AddParam('VALOR', VlrPag);
        TxQuery.AddParam('TROCO', TrocoPag);
        TxQuery.ExecSQL;
      end;

      if PagArr.Count > 1 then
        TipoPgmFinal := 9
      else
        TipoPgmFinal := PrimeiroTipo;

      CliNome := GetJsonStr(BodyObj, 'cli_nome', 'Cli_nome', '').Trim;
      ObsPed := GetJsonStr(BodyObj, 'obs', 'Obs', '').Trim;

      TxQuery.Clear;
      TxQuery.Add('UPDATE PEDIDOS SET');
      TxQuery.Add('  PED_VALOR = :VALOR,');
      TxQuery.Add('  PED_DESCONTO = :DESCONTO,');
      TxQuery.Add('  PED_VLR_PAGO = :VLR_PAGO,');
      TxQuery.Add('  PED_TROCO = :TROCO,');
      TxQuery.Add('  PED_TIPO_PGM = :TIPO_PGM,');
      TxQuery.Add('  PED_STATUS_FICHA = ''F'',');
      TxQuery.Add('  PED_ESTADO = ''3'',');
      TxQuery.Add('  PED_PAGO = ''S'',');
      TxQuery.Add('  PED_DATA = :DATA,');
      TxQuery.Add('  PED_HORA = :HORA');
      if not CliNome.IsEmpty then
        TxQuery.Add('  , PED_CLI_NOME = :CLI_NOME');
      if not ObsPed.IsEmpty then
        TxQuery.Add('  , PED_OBS = :OBS');
      TxQuery.Add('WHERE PED_CODIGO = :PED');
      TxQuery.AddParam('VALOR', Subtotal);
      TxQuery.AddParam('DESCONTO', Desconto);
      TxQuery.AddParam('VLR_PAGO', TotalLiquido);
      TxQuery.AddParam('TROCO', SomaTroco);
      TxQuery.AddParam('TIPO_PGM', TipoPgmFinal);
      TxQuery.AddParam('DATA', Date);
      TxQuery.AddParam('HORA', Now);
      if not CliNome.IsEmpty then
        TxQuery.AddParam('CLI_NOME', Copy(CliNome, 1, 200));
      if not ObsPed.IsEmpty then
        TxQuery.AddParam('OBS', Copy(ObsPed, 1, 100));
      TxQuery.AddParam('PED', CodPedido);
      TxQuery.ExecSQL;

      TxQuery.Clear;
      TxQuery.Add('UPDATE MESAS SET MES_ESTADO = ''A'' WHERE MES_CODIGO = :MESA');
      TxQuery.AddParam('MESA', CodMesa);
      TxQuery.ExecSQL;

      TPdvSchemaService.CommitTx(TxQuery);
    except
      TPdvSchemaService.RollbackTx(TxQuery);
      raise;
    end;
    finally
      FMesaLock.Leave;
    end;

    ResObj := MontarPedidoJson(CodPedido);
    Res.Send<TJSONObject>(ResObj).Status(THTTPStatus.OK);
  finally
    BodyObj.Free;
  end;
end;

class procedure TMesasController.PostStatus(Req: THorseRequest; Res: THorseResponse; Next: TProc);
var
  Query: iQuery;
  Codigo: Integer;
  Status: string;
begin
  TPdvSchemaService.GarantirEstrutura;
  Query := TDatabase.Query;
  Codigo := 0;
  Status := '';
  if Req.Params.ContainsKey('codigo') then
    Codigo := Req.Params['codigo'].ToInteger();
  if Req.Params.ContainsKey('status') then
    Status := Req.Params['status'];
  Query.Clear;
  Query.Add('UPDATE MESAS SET MES_ESTADO = :STATUS WHERE MES_CODIGO = :CODIGO');
  Query.AddParam('CODIGO', Codigo);
  Query.AddParam('STATUS', Status);
  Query.ExecSQL;
  Res.Send<TJSONObject>(TJSONObject.Create.AddPair('status', Status)).Status(THTTPStatus.OK);
end;

class procedure TMesasController.Router;
begin
  THorse
    .Group
      .Prefix('/v1')
      .Route('/mesas')
        .Get(Get)
        .Post(CriarMesa)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/mesas/:codigo')
        .Get(GetMesa)
        .Put(AtualizarMesa)
        .Delete(DeletarMesa)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/mesas/:codigo/status/:status')
        .Post(PostStatus)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/mesas/:codigo/conta')
        .Get(GetConta)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/mesas/:codigo/itens')
        .Post(AdicionarItens)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/mesas/:codigo/itens/:itemId')
        .Delete(RemoverItem)
      .&End
    .Group
      .Prefix('/v1')
      .Route('/mesas/:codigo/fechar')
        .Post(FecharConta)
      .&End;
end;

class procedure TMesasController.Registrar;
begin
  Router;
end;

initialization
  TMesasController.FMesaLock := TCriticalSection.Create;

finalization
  TMesasController.FMesaLock.Free;

end.
